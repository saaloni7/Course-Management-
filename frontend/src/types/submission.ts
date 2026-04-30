export interface Submission {
  id: string;
  enrollment_id: string;
  assignment_id: string;
  student_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  ai_summary: string | null;
  ai_strengths: string | null;
  ai_weaknesses: string | null;
  ai_suggested_score: number | null;
  ai_analyzed_at: string | null;
  created_at: string;
  updated_at: string;
}
