export interface CourseAnalytics {
  course_id: string;
  course_code: string;
  course_title: string;
  total_enrolled: number;
  capacity: number;
  fill_rate: number;
  total_assignments: number;
  average_score: number;
}

export interface PlatformAnalytics {
  total_users: number;
  total_students: number;
  total_instructors: number;
  total_admins: number;
  total_courses: number;
  total_published_courses: number;
  total_enrollments: number;
  total_active_enrollments: number;
  enrollments_by_status: Record<string, number>;
}

export interface InstructorAnalytics {
  instructor_id: string;
  courses_taught: number;
  total_students: number;
  average_class_size: number;
  courses: CourseAnalytics[];
}

export interface StudentAnalytics {
  student_id: string;
  enrolled_courses: number;
  completed_courses: number;
  average_gpa: number;
  total_credits: number;
}
