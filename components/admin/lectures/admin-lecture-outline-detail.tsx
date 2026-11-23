"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { AdminLectureOutlineChips } from "@/components/admin/lectures/admin-lecture-outline-chips";
import { questionOffset } from "@/components/admin/lectures/admin-lecture-outline-chips";
import { AdminLecturePart5SearchDialog } from "@/components/admin/lectures/admin-lecture-part5-bank";
import { AdminLectureQuestionKind } from "@/components/admin/lectures/admin-lecture-question-kind";
import { outlineDraftKey } from "@/components/admin/lectures/use-lecture-outline";
import type { LectureOutlineController } from "@/components/admin/lectures/use-lecture-outline";
import { LecturePart1View } from "@/components/lectures/lecture-part1-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copy } from "@/lib/copy/vi";
import {
	LECTURE_TEST_PARTS,
	type LectureExerciseKind,
	type LectureTestPart,
} from "@/lib/lectures/exercise";
import type { LectureQuestionInsert } from "@/lib/lectures/options";
import type { OutlineMode } from "@/components/admin/lectures/lecture-outline";
import { cn } from "@/lib/utils";

const KINDS = ["multiple_choice", "highlight", "rewrite", "fill_blank"] as const;

export function AdminLectureOutlineDetail({
	mode,
	outline,
}: {
	mode: OutlineMode;
	outline: LectureOutlineController;
}) {
	const paneRef = useRef<HTMLElement>(null);
	const clearFocusRef = useRef(outline.clearFocus);
	clearFocusRef.current = outline.clearFocus;
	const fields = copy.admin.lectures.fields;
	const itemLabel = mode === "lesson" ? fields.midLectureItem : fields.outlineSection;
	const [bankOpen, setBankOpen] = useState(false);
	const open = outline.open;

	useEffect(() => {
		if (!outline.focus) return;
		const root = paneRef.current;
		root?.scrollIntoView({ block: "start" });
		if (outline.focus === "section") {
			root?.querySelector<HTMLElement>("[data-outline-focus]")?.focus();
		} else {
			const question = root?.querySelector<HTMLElement>("[data-outline-question]");
			const target =
				question?.querySelector<HTMLElement>("[data-outline-focus]") ??
				question?.querySelector<HTMLElement>("input, textarea");
			target?.focus();
		}
		clearFocusRef.current();
	}, [outline.focus]);

	if (open.mode === "none") {
		return (
			<p className="flex-1 rounded-[12px] border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
				{mode === "lesson" ? fields.midLectureEmpty : fields.exerciseEmpty}
			</p>
		);
	}

	const draft = open.mode === "draft-section";
	const sectionIndex = draft
		? outline.sections.length
		: outline.keys.indexOf(open.key);
	const meta = open.meta;
	const part: LectureTestPart | undefined =
		mode === "test" ? (meta.part ?? "5") : undefined;
	const bankOnly = part != null && part !== "5";
	const question = open.mode === "section" ? open.question : null;
	const questionIsNew = open.mode === "section" && open.questionIsNew;
	const showQuestion = open.mode === "section" && question != null;
	const questionNumber =
		questionOffset(outline.sections, sectionIndex) +
		(questionIsNew
			? (outline.sections[sectionIndex]?.questions.length ?? 0)
			: (open.mode === "section" ? (open.questionIndex ?? 0) : 0)) +
		1;
	const newItem = draft || questionIsNew;

	return (
		<section
			ref={paneRef}
			className={cn(
				"min-w-0 flex-1 scroll-mt-4 space-y-4 rounded-[16px] border p-4",
				newItem ? "border-dashed border-border" : "border-border",
			)}
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<h3 className="text-sm font-semibold">
					{itemLabel(sectionIndex + 1, meta.title)}
				</h3>
				{draft ? null : (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => outline.removeSection(open.key)}
					>
						{mode === "lesson" ? fields.deleteMidLecture : fields.deleteSection}
					</Button>
				)}
			</div>
			<div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-end">
				<div className="space-y-2">
					<Label htmlFor="outline-section-title">
						{mode === "lesson" ? fields.midLectureTitle : fields.sectionTitle}
					</Label>
					<Input
						id="outline-section-title"
						value={meta.title}
						data-outline-focus={outline.focus === "section" ? "" : undefined}
						onChange={(event) => outline.setTitle(event.target.value)}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="outline-section-kind">
						{mode === "test" ? fields.testSectionKind : fields.kind}
					</Label>
					{mode === "test" ? (
						<select
							id="outline-section-kind"
							className="flex h-9 w-full rounded-[10px] border border-border bg-surface px-3 text-sm shadow-sm"
							value={part}
							disabled={outline.kindLocked}
							onChange={(event) =>
								outline.setPart(event.target.value as LectureTestPart)
							}
						>
							{LECTURE_TEST_PARTS.map((item) => (
								<option key={item} value={item}>
									{fields.testSectionPart(item)}
								</option>
							))}
						</select>
					) : (
						<select
							id="outline-section-kind"
							className="flex h-9 w-full rounded-[10px] border border-border bg-surface px-3 text-sm shadow-sm"
							value={meta.kind}
							disabled={outline.kindLocked}
							onChange={(event) =>
								outline.setKind(event.target.value as LectureExerciseKind)
							}
						>
							{KINDS.map((kind) => (
								<option key={kind} value={kind}>
									{fields.kinds[kind]}
								</option>
							))}
						</select>
					)}
				</div>
			</div>
			<div className="lg:hidden">
				<AdminLectureOutlineChips
					sections={outline.sections}
					sectionIndex={sectionIndex}
					active
					questionIndex={open.mode === "section" ? open.questionIndex : null}
					questionIsNew={questionIsNew}
					onSelect={(questionIndex) => {
						if (draft) return;
						outline.selectQuestion(open.key, questionIndex);
					}}
					onAdd={() =>
						outline.addQuestion(draft ? outlineDraftKey : open.key)
					}
				/>
			</div>
			{showQuestion ? null : (
				<p className="text-sm text-muted-foreground">{fields.sectionNoQuestions}</p>
			)}
			{showQuestion && question ? (
				<div data-outline-question className="space-y-3">
					<div className="flex items-center justify-between gap-3">
						<h3 className="text-sm font-semibold">
							{fields.questionNumber(questionNumber)}
						</h3>
						{mode === "test" ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								data-outline-focus={bankOnly ? "" : undefined}
								onClick={() => setBankOpen(true)}
							>
								<Search className="size-3.5" />
								{fields.searchBank}
							</Button>
						) : null}
					</div>
					{bankOnly && question.payload.bankQuestionId ? (
						<BankQuestionPreview question={question} />
					) : bankOnly ? null : (
						<AdminLectureQuestionKind
							question={question}
							index={sectionIndex * 100 + (open.questionIndex ?? outline.sections.length)}
							lockKind
							collapseExplanation={mode === "test"}
							onChange={outline.patchQuestion}
						/>
					)}
					{question.payload.bankQuestionId ? (
						<p className="text-xs text-muted-foreground">{fields.bankSource}</p>
					) : null}
				</div>
			) : null}
			{noticeRow(outline.notice)}
			<div className="flex flex-wrap gap-2">
				{outline.unfinished ? (
					<Button type="button" variant="outline" size="sm" onClick={outline.discard}>
						{newItem ? fields.discardItem : fields.discardChanges}
					</Button>
				) : null}
				{open.mode === "section" && !questionIsNew && open.questionIndex != null ? (
					<Button type="button" variant="outline" size="sm" onClick={outline.removeQuestion}>
						{fields.deleteQuestion}
					</Button>
				) : null}
				{outline.unfinished ? (
					<Button
						type="button"
						size="sm"
						disabled={outline.saveDisabled}
						onClick={outline.save}
					>
						{draft || !question
							? mode === "lesson"
								? fields.saveMidLecture
								: fields.saveSection
							: fields.saveQuestion}
					</Button>
				) : null}
			</div>
			{mode === "test" && showQuestion ? (
				<AdminLecturePart5SearchDialog
					part={part}
					open={bankOpen}
					onOpenChange={setBankOpen}
					onFilled={outline.fillFromBank}
				/>
			) : null}
		</section>
	);
}

function BankQuestionPreview({ question }: { question: LectureQuestionInsert }) {
	const payload = question.payload;
	const options = (
		<ul className="space-y-2 text-sm">
			{question.options.map((option) => (
				<li key={option.id}>
					<span className="mr-2 font-semibold">{option.label}.</span>
					{option.text}
				</li>
			))}
		</ul>
	);
	if (payload.part === "1") {
		return <LecturePart1View payload={payload}>{options}</LecturePart1View>;
	}
	return (
		<div className="space-y-3">
			{payload.transcript ? (
				<p className="line-clamp-6 whitespace-pre-wrap text-sm text-muted-foreground">
					{payload.transcript}
				</p>
			) : null}
			{payload.passages?.map((passage, index) => (
				<p
					key={`${passage.title}-${index}`}
					className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground"
				>
					{passage.title ? `${passage.title}. ` : ""}
					{passage.content.replace(/<[^>]+>/g, " ")}
				</p>
			))}
			{question.stem ? <p className="text-sm font-medium">{question.stem}</p> : null}
			{options}
		</div>
	);
}

function noticeRow(notice: string | null) {
	if (!notice) return null;
	return <p className="text-sm text-destructive">{notice}</p>;
}
