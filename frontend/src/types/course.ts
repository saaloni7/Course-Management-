export type CourseStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface Course {
  id: string;
  code: string;
  title: string;
  description: string | null;
  credits: number;
  capacity: number;
  status: CourseStatus;
  start_date: string | null;
  end_date: string | null;
  instructor_id: string;
  created_at: string;
  updated_at: string;
}

export interface CourseDetail extends Course {
  enrolled_count: number;
  available_seats: number;
}

export interface CourseCreatePayload {
  code: string;
  title: string;
  description?: string;
  credits: number;
  capacity: number;
  status: CourseStatus;
  start_date?: string;
  end_date?: string;
  instructor_id?: string;
}

export interface CourseUpdatePayload extends Partial<Omit<CourseCreatePayload, "code">> {}

export interface CourseFilters {
  search: string;
  status?: CourseStatus | "ALL";
  instructorId?: string;
}
