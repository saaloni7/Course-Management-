export type EnrollmentStatus = "PENDING" | "ACTIVE" | "COMPLETED" | "DROPPED";

export interface Enrollment {
  id: string;
  student_id: string;
  course_id: string;
  status: EnrollmentStatus;
  created_at: string;
  updated_at: string;
}

export interface EnrollmentCreatePayload {
  course_id: string;
  student_id?: string;
}

export interface EnrollmentUpdatePayload {
  status: EnrollmentStatus;
}
