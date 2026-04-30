export interface Grade {
  id: string;
  enrollment_id: string;
  assignment_id: string;
  points: number;
  feedback: string | null;
  graded_by_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface GradeCreatePayload {
  enrollment_id: string;
  assignment_id: string;
  points: number;
  feedback?: string;
}

export interface GradeUpdatePayload {
  points?: number;
  feedback?: string;
}

export interface GpaSummary {
  student_id: string;
  course_id: string | null;
  total_weighted_score: number;
  total_weight: number;
  gpa_percentage: number;
  letter_grade: string;
  grades: Grade[];
}
