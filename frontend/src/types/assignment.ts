export interface Assignment {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  max_points: number;
  weight: number;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentCreatePayload {
  course_id: string;
  title: string;
  description?: string;
  max_points: number;
  weight: number;
  due_date?: string;
}

export interface AssignmentUpdatePayload extends Partial<Omit<AssignmentCreatePayload, "course_id">> {}
