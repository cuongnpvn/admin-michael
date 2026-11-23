"use server";

import {
  AdminAccessError,
  requireAdminSession,
} from "@/lib/admin/auth/require-admin";
import { fetchQuestionExplanationsByIds } from "@/lib/content/question-explanations-db";
import { normalizeQuestionTranslations } from "@/lib/content/question-metadata";
import type { QuestionExplanation } from "@/lib/content/question-explanation";
import {
  explanationFromUnknown,
  lectureBankSlug,
  LECTURE_PART_RANGES,
} from "@/lib/lectures/exercise";
import type {
  LecturePassageCopy,
  LecturePassageLayout,
  LectureTestPart,
} from "@/lib/lectures/exercise";
import type { LectureOptionLabel } from "@/lib/lectures/types";
import { copy } from "@/lib/copy/vi";
import type { QuestionTranslationEntry } from "@/types/ui";
import type { LectureBankResult } from "@/lib/admin/lectures/bank-actions";

export type LectureBankCopy = {
  bankQuestionId: string;
  stem: string;
  options: { label: LectureOptionLabel; text: string }[];
  correctLabel: LectureOptionLabel;
  explanation: QuestionExplanation;
  part: LectureTestPart;
  bankBookId: string;
  bankTestId: string;
  bankItemNumber: number;
  bankGroupId?: string;
  groupAudioStart?: number;
  groupAudioEnd?: number;
  transcript?: string;
  translations?: QuestionTranslationEntry[];
  passages?: LecturePassageCopy[];
  layout?: LecturePassageLayout;
};

const OPTION_LABELS = new Set<LectureOptionLabel>(["A", "B", "C", "D"]);
const GROUPED_PARTS = new Set<LectureTestPart>(["3", "4", "6", "7"]);

type QuestionRow = {
  id: string;
  part: string;
  prompt: string;
  correct_option_id: string | null;
  global_item_number: number;
  translations: unknown;
  listening_group_id: string | null;
  reading_passage_set_id: string | null;
};

function accessError(code: string): string {
  if (code === "not_signed_in") return copy.admin.lectures.errors.notSignedIn;
  if (code === "not_admin") return copy.admin.lectures.errors.notAdmin;
  return copy.admin.lectures.errors.generic;
}

function itemInPart(part: LectureTestPart, itemNumber: number): boolean {
  const [start, end] = LECTURE_PART_RANGES[part];
  return Number.isInteger(itemNumber) && itemNumber >= start && itemNumber <= end;
}

function asQuestion(row: Record<string, unknown>): QuestionRow {
  return {
    id: String(row.id),
    part: String(row.part),
    prompt: String(row.prompt ?? ""),
    correct_option_id:
      row.correct_option_id == null ? null : String(row.correct_option_id),
    global_item_number: Number(row.global_item_number),
    translations: row.translations,
    listening_group_id:
      row.listening_group_id == null ? null : String(row.listening_group_id),
    reading_passage_set_id:
      row.reading_passage_set_id == null
        ? null
        : String(row.reading_passage_set_id),
  };
}

const QUESTION_COLUMNS =
  "id, part, prompt, correct_option_id, global_item_number, translations, listening_group_id, reading_passage_set_id";

export async function copyLectureTestQuestions(
  bookId: string,
  testId: string,
  part: LectureTestPart,
  globalItemNumber: number,
): Promise<LectureBankResult<LectureBankCopy[]>> {
  const bankBookId = lectureBankSlug(bookId);
  const bankTestId = lectureBankSlug(testId);
  if (!bankBookId || !bankTestId || !itemInPart(part, globalItemNumber)) {
    return { ok: false, error: copy.admin.lectures.errors.questionNotFound };
  }

  try {
    const { supabase } = await requireAdminSession();
    const { data, error } = await supabase
      .from("questions")
      .select(QUESTION_COLUMNS)
      .eq("book_id", bankBookId)
      .eq("test_id", bankTestId)
      .eq("part", part)
      .eq("global_item_number", globalItemNumber)
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) {
      return { ok: false, error: copy.admin.lectures.errors.questionNotFound };
    }

    const anchor = asQuestion(data as Record<string, unknown>);
    let rows = [anchor];
    let transcript = "";
    let passages: LecturePassageCopy[] | undefined;
    let layout: LecturePassageLayout | undefined;
    let bankGroupId: string | undefined;

    if (part === "3" || part === "4") {
      if (!anchor.listening_group_id) {
        return { ok: false, error: copy.admin.lectures.errors.questionNotFound };
      }
      bankGroupId = anchor.listening_group_id;
      const [{ data: groupRows, error: groupError }, { data: group, error: transcriptError }] =
        await Promise.all([
          supabase
            .from("questions")
            .select(QUESTION_COLUMNS)
            .eq("listening_group_id", bankGroupId)
            .order("global_item_number", { ascending: true }),
          supabase
            .from("listening_groups")
            .select("transcript")
            .eq("id", bankGroupId)
            .maybeSingle(),
        ]);
      if (groupError) return { ok: false, error: groupError.message };
      if (transcriptError) return { ok: false, error: transcriptError.message };
      rows = (groupRows ?? []).map((row) => asQuestion(row as Record<string, unknown>));
      transcript = String(group?.transcript ?? "").trim();
    } else if (part === "6" || part === "7") {
      if (!anchor.reading_passage_set_id) {
        return { ok: false, error: copy.admin.lectures.errors.questionNotFound };
      }
      bankGroupId = anchor.reading_passage_set_id;
      const [{ data: setRows, error: setError }, { data: set, error: layoutError }, { data: passageRows, error: passageError }] =
        await Promise.all([
          supabase
            .from("questions")
            .select(QUESTION_COLUMNS)
            .eq("reading_passage_set_id", bankGroupId)
            .order("global_item_number", { ascending: true }),
          supabase
            .from("reading_passage_sets")
            .select("layout")
            .eq("id", bankGroupId)
            .maybeSingle(),
          supabase
            .from("reading_passages")
            .select("title, content, sort_order, translations")
            .eq("passage_set_id", bankGroupId)
            .order("sort_order", { ascending: true }),
        ]);
      if (setError) return { ok: false, error: setError.message };
      if (layoutError) return { ok: false, error: layoutError.message };
      if (passageError) return { ok: false, error: passageError.message };
      rows = (setRows ?? []).map((row) => asQuestion(row as Record<string, unknown>));
      const setLayout = String(set?.layout ?? "");
      if (setLayout === "single" || setLayout === "double" || setLayout === "triple") {
        layout = setLayout;
      }
      passages = (passageRows ?? []).flatMap((row) => {
        const title = String(row.title ?? "");
        const content = String(row.content ?? "");
        if (!title.trim() && !content.trim()) return [];
        const translations = normalizeQuestionTranslations(row.translations);
        return [
          {
            title,
            content,
            ...(translations.length > 0 ? { translations } : {}),
          },
        ];
      });
    } else if (part === "2") {
      const { data: spoken, error: spokenError } = await supabase
        .from("listening_part2_items")
        .select("transcript")
        .eq("question_id", anchor.id)
        .maybeSingle();
      if (spokenError) return { ok: false, error: spokenError.message };
      transcript = String(spoken?.transcript ?? "").trim();
    }

    if (rows.length === 0) {
      return { ok: false, error: copy.admin.lectures.errors.questionNotFound };
    }

    const numbers = rows
      .map((row) => row.global_item_number)
      .filter((number) => Number.isInteger(number));
    const groupAudioStart = numbers.length > 0 ? Math.min(...numbers) : undefined;
    const groupAudioEnd = numbers.length > 0 ? Math.max(...numbers) : undefined;
    const sharedTranslations = rows
      .map((row) => normalizeQuestionTranslations(row.translations))
      .find((entries) => entries.length > 0);

    const optionIds = rows.map((row) => row.id);
    const [{ data: optionData, error: optionError }, explanations] = await Promise.all([
      supabase
        .from("answer_options")
        .select("id, question_id, label, text, sort_order")
        .in("question_id", optionIds)
        .order("sort_order", { ascending: true }),
      fetchQuestionExplanationsByIds(supabase, optionIds),
    ]);
    if (optionError) return { ok: false, error: optionError.message };

    const optionsByQuestion = new Map<string, { id: string; label: string; text: string }[]>();
    for (const option of optionData ?? []) {
      const questionId = String(option.question_id);
      const list = optionsByQuestion.get(questionId) ?? [];
      list.push({
        id: String(option.id),
        label: String(option.label),
        text: String(option.text ?? ""),
      });
      optionsByQuestion.set(questionId, list);
    }

    const copies = rows.flatMap((row) => {
      const optionRows = optionsByQuestion.get(row.id) ?? [];
      const options = optionRows.flatMap((option) => {
        const label = option.label as LectureOptionLabel;
        if (!OPTION_LABELS.has(label)) return [];
        return [{ label, text: option.text }];
      });
      if (options.length === 0) return [];
      const correctRow = optionRows.find((option) => option.id === row.correct_option_id);
      const correctLabel = (correctRow?.label ?? options[0]?.label) as LectureOptionLabel;
      const prompt = row.prompt.replace(/\s+/g, " ").trim();
      const stem = prompt || (part === "2" ? transcript : "");
      const ownTranslations = normalizeQuestionTranslations(row.translations);
      const translations =
        GROUPED_PARTS.has(part) && sharedTranslations
          ? sharedTranslations
          : ownTranslations;

      return [
        {
          bankQuestionId: row.id,
          stem,
          options,
          correctLabel: OPTION_LABELS.has(correctLabel)
            ? correctLabel
            : options[0]!.label,
          explanation: explanationFromUnknown(explanations.get(row.id)),
          part,
          bankBookId,
          bankTestId,
          bankItemNumber: row.global_item_number,
          ...(bankGroupId ? { bankGroupId } : {}),
          ...(part === "3" || part === "4"
            ? {
                ...(groupAudioStart != null ? { groupAudioStart } : {}),
                ...(groupAudioEnd != null ? { groupAudioEnd } : {}),
                ...(transcript ? { transcript } : {}),
              }
            : {}),
          ...(part === "2" && transcript ? { transcript } : {}),
          ...(translations.length > 0 ? { translations } : {}),
          ...(passages && passages.length > 0 ? { passages } : {}),
          ...(layout ? { layout } : {}),
        } satisfies LectureBankCopy,
      ];
    });

    if (copies.length === 0) {
      return { ok: false, error: copy.admin.lectures.errors.generic };
    }
    return { ok: true, data: copies };
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return { ok: false, error: accessError(error.message) };
    }
    return { ok: false, error: copy.admin.lectures.errors.generic };
  }
}
