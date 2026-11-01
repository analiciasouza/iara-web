import type { LessonPlanReport, TeacherUsage } from "#/api/reports";

export const LESSON_PLAN_REPORT_ROUTE = "GET /api/v1/reports/lesson-plans/";
export const LESSON_PLAN_EXPORT_ROUTE =
	"GET /api/v1/reports/lesson-plans/export/";
export const TEACHER_USAGE_ROUTE = "GET /api/v1/reports/teachers/";
export const TEACHER_EXPORT_ROUTE = "GET /api/v1/reports/teachers/export/";

export const LESSON_PLAN_REPORT: LessonPlanReport = {
	total: 1234,
	completed: 1000,
	failed: 200,
	in_progress: 34,
	success_rate: 81.0,
	average_generation_seconds: 75,
	by_subject: [
		{ name: "Matemática", total: 800, completed: 700 },
		{ name: "História", total: 434, completed: 300 },
	],
	by_grade: [{ name: "7º ano", total: 1234, completed: 1000 }],
	feedback_total: 10,
	feedback_positive: 8,
	feedback_negative: 2,
	approval_rate: 80,
	approval_by_version: [
		{
			prompt_version: "v2",
			model_used: "qwen-plus",
			total: 10,
			positive: 8,
			negative: 2,
			approval_rate: 80,
		},
	],
};

export const EMPTY_LESSON_PLAN_REPORT: LessonPlanReport = {
	total: 0,
	completed: 0,
	failed: 0,
	in_progress: 0,
	success_rate: 0,
	average_generation_seconds: null,
	by_subject: [],
	by_grade: [],
	feedback_total: 0,
	feedback_positive: 0,
	feedback_negative: 0,
	approval_rate: 0,
	approval_by_version: [],
};

export const BUSY_TEACHER: TeacherUsage = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c1",
	name: "Bia Barros",
	email: "bia@escola.com",
	is_active: true,
	institutions: ["Escola Aurora", "Escola Boa Vista"],
	lesson_plans: 12,
	completed_lesson_plans: 10,
	// Meio-dia UTC: a data exibida é a mesma em qualquer fuso.
	last_lesson_plan_at: "2026-10-20T12:00:00Z",
};

export const IDLE_TEACHER: TeacherUsage = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c2",
	name: "Caio Costa",
	email: "caio@escola.com",
	is_active: false,
	institutions: [],
	lesson_plans: 0,
	completed_lesson_plans: 0,
	last_lesson_plan_at: null,
};
