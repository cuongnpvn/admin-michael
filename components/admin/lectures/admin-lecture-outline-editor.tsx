"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AdminLectureOutlineDetail } from "@/components/admin/lectures/admin-lecture-outline-detail";
import { useLectureOutline } from "@/components/admin/lectures/use-lecture-outline";
import type { OutlineMode } from "@/components/admin/lectures/lecture-outline";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { copy } from "@/lib/copy/vi";
import type { LectureQuestionInsert } from "@/lib/lectures/options";

export function AdminLectureOutlineEditor({
	mode,
	questions,
	onChange,
	onPendingChange,
}: {
	mode: OutlineMode;
	questions: LectureQuestionInsert[];
	onChange: (questions: LectureQuestionInsert[]) => void;
	onPendingChange?: (pending: boolean) => void;
}) {
	const outline = useLectureOutline({
		mode,
		questions,
		onChange,
		onPendingChange,
	});
	const [dialogOpen, setDialogOpen] = useState(false);
	const fields = copy.admin.lectures.fields;
	const lesson = mode === "lesson";
	const heading = lesson ? fields.midLecture : fields.testSections;
	const itemLabel = lesson ? fields.midLectureItem : fields.outlineSection;
	const addLabel = lesson ? fields.addMidLecture : fields.addSection;
	const deleteLabel = lesson ? fields.deleteMidLecture : fields.deleteSection;

	function edit(key: string) {
		outline.selectSection(key);
		setDialogOpen(true);
	}

	function add() {
		outline.addSection();
		setDialogOpen(true);
	}

	function handleOpenChange(next: boolean) {
		if (next) {
			setDialogOpen(true);
			return;
		}
		if (outline.unfinished) {
			if (window.confirm(fields.unsavedChoice)) outline.save();
			else outline.discard();
		}
		setDialogOpen(false);
	}

	const open = outline.open;
	const editingIndex =
		open.mode === "section" ? outline.keys.indexOf(open.key) : outline.sections.length;
	const editingTitle = open.mode === "none" ? "" : open.meta.title;

	return (
		<div className="space-y-4">
			<h2 className="text-base font-semibold">{heading}</h2>
			{outline.sections.length === 0 ? (
				<p className="rounded-[12px] border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
					{lesson ? fields.midLectureEmpty : fields.exerciseEmpty}
				</p>
			) : (
				<ul className="space-y-2">
					{outline.sections.map((section, index) => {
						const key = outline.keys[index];
						if (!key) return null;
						const hint = lesson
							? fields.kinds[section.kind]
							: fields.testSectionPart(section.part ?? "5");
						return (
							<li
								key={key}
								className="flex items-center gap-3 rounded-[12px] border border-border px-4 py-3"
							>
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium">
										{itemLabel(index + 1, section.title)}
									</p>
									<p className="text-xs text-muted-foreground">
										{hint} · {fields.questionCount(section.questions.length)}
									</p>
								</div>
								<Button
									type="button"
									variant="outline"
									size="icon"
									aria-label={fields.editSection}
									title={fields.editSection}
									onClick={() => edit(key)}
								>
									<Pencil className="size-4" />
								</Button>
								<Button
									type="button"
									variant="outline"
									size="icon"
									aria-label={deleteLabel}
									title={deleteLabel}
									onClick={() => outline.removeSection(key)}
								>
									<Trash2 className="size-4" />
								</Button>
							</li>
						);
					})}
				</ul>
			)}
			<Button type="button" variant="outline" size="sm" onClick={add}>
				<Plus className="size-4" />
				{addLabel}
			</Button>
			<Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
				<DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
					<DialogHeader>
						<DialogTitle className="text-base">
							{itemLabel(editingIndex + 1, editingTitle)}
						</DialogTitle>
						<DialogDescription className="sr-only">{heading}</DialogDescription>
					</DialogHeader>
					<AdminLectureOutlineDetail mode={mode} outline={outline} />
				</DialogContent>
			</Dialog>
		</div>
	);
}
