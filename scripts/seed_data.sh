#!/usr/bin/env bash
set -euo pipefail

API="${API_BASE_URL:-http://localhost:8080/api/v1}"

ADMIN_EMAIL="${ADMIN_EMAIL:-admin@coursemgmt.io}"
ADMIN_PW="${ADMIN_PW:-ChangeMe123!}"

INSTRUCTOR_EMAIL="${INSTRUCTOR_EMAIL:-instructor@coursemgmt.io}"
INSTRUCTOR_PW="${INSTRUCTOR_PW:-Instructor123!}"

STUDENT_EMAIL="${STUDENT_EMAIL:-student@coursemgmt.io}"
STUDENT_PW="${STUDENT_PW:-Student123!}"

login() {
  local email="$1" pw="$2"
  curl -s -X POST "$API/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"$pw\"}" \
    | python -c "import json,sys;print(json.load(sys.stdin)['access_token'])"
}

ensure_user() {
  local email="$1" pw="$2" first="$3" last="$4" role="$5"
  curl -s -o /dev/null -X POST "$API/auth/register" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"$pw\",\"first_name\":\"$first\",\"last_name\":\"$last\",\"role\":\"$role\"}" || true
}

echo "==> Ensuring users exist"
ensure_user "$INSTRUCTOR_EMAIL" "$INSTRUCTOR_PW" "Ivy" "Instructor" "INSTRUCTOR"
ensure_user "$STUDENT_EMAIL" "$STUDENT_PW" "Sam" "Student" "STUDENT"
ensure_user "alice@coursemgmt.io" "Alice123!" "Alice" "Anderson" "STUDENT"
ensure_user "bob@coursemgmt.io" "Bob12345!" "Bob" "Brown" "STUDENT"

INSTRUCTOR_TOKEN=$(login "$INSTRUCTOR_EMAIL" "$INSTRUCTOR_PW")
ADMIN_TOKEN=$(login "$ADMIN_EMAIL" "$ADMIN_PW")
echo "instructor token len=${#INSTRUCTOR_TOKEN}; admin token len=${#ADMIN_TOKEN}"

create_course() {
  local code="$1" title="$2" desc="$3" credits="$4" capacity="$5"
  curl -s -X POST "$API/courses" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $INSTRUCTOR_TOKEN" \
    -d "{\"code\":\"$code\",\"title\":\"$title\",\"description\":\"$desc\",\"credits\":$credits,\"capacity\":$capacity,\"status\":\"PUBLISHED\"}"
}

echo "==> Creating courses (will skip if code already exists)"
COURSE1=$(create_course "CS101" "Intro to Computer Science" \
  "Foundations of programming, algorithms, and computational thinking. Hands-on labs with Python." \
  3 30)
COURSE2=$(create_course "MATH204" "Linear Algebra" \
  "Vector spaces, linear transformations, eigenvalues, and applications to data science." \
  4 25)
COURSE3=$(create_course "DATA310" "Data Structures and Algorithms" \
  "Arrays, lists, trees, graphs, complexity analysis, sorting and searching algorithms." \
  3 28)
COURSE4=$(create_course "ENG150" "Technical Writing" \
  "Crafting clear documentation, design specs, and API references for engineering audiences." \
  2 40)

extract_id() {
  echo "$1" | python -c "import json,sys;d=json.load(sys.stdin);print(d.get('id') or '')" 2>/dev/null || echo ""
}

ID1=$(extract_id "$COURSE1")
ID2=$(extract_id "$COURSE2")
ID3=$(extract_id "$COURSE3")
ID4=$(extract_id "$COURSE4")
echo "courses created: $ID1 $ID2 $ID3 $ID4"

# If any course wasn't returned (already existed), look it up
list_courses_json=$(curl -s "$API/courses?size=100" -H "Authorization: Bearer $INSTRUCTOR_TOKEN")
get_course_id_by_code() {
  local code="$1"
  echo "$list_courses_json" | python -c "
import json, sys
data = json.load(sys.stdin)
for c in data.get('items', []):
    if c['code'] == '$code':
        print(c['id'])
        break
"
}
[ -z "$ID1" ] && ID1=$(get_course_id_by_code CS101)
[ -z "$ID2" ] && ID2=$(get_course_id_by_code MATH204)
[ -z "$ID3" ] && ID3=$(get_course_id_by_code DATA310)
[ -z "$ID4" ] && ID4=$(get_course_id_by_code ENG150)
echo "resolved course ids: $ID1 / $ID2 / $ID3 / $ID4"

create_assignment() {
  local course_id="$1" title="$2" max_pts="$3" weight="$4"
  curl -s -X POST "$API/assignments" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $INSTRUCTOR_TOKEN" \
    -d "{\"course_id\":\"$course_id\",\"title\":\"$title\",\"max_points\":$max_pts,\"weight\":$weight}"
}

echo "==> Creating assignments per course"
A1A=$(create_assignment "$ID1" "Hello World Lab" 100 1)
A1B=$(create_assignment "$ID1" "Midterm Exam" 100 2)
A1C=$(create_assignment "$ID1" "Final Project" 100 3)

A2A=$(create_assignment "$ID2" "Matrix Operations" 50 1)
A2B=$(create_assignment "$ID2" "Eigenvalues Quiz" 50 1)

A3A=$(create_assignment "$ID3" "Big-O Worksheet" 100 1)
A3B=$(create_assignment "$ID3" "Tree Traversal Lab" 100 2)

A4A=$(create_assignment "$ID4" "Tutorial Article" 100 1)
A4B=$(create_assignment "$ID4" "API Reference Doc" 100 2)

echo "==> Enrolling student"
STUDENT_TOKEN=$(login "$STUDENT_EMAIL" "$STUDENT_PW")
enroll_student() {
  local course_id="$1"
  curl -s -o /dev/null -X POST "$API/enrollments" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $STUDENT_TOKEN" \
    -d "{\"course_id\":\"$course_id\"}" || true
}
enroll_student "$ID1"
enroll_student "$ID2"
enroll_student "$ID4"

echo "==> Posting grades for student"
# Need enrollment IDs to post grades
mine=$(curl -s "$API/enrollments" -H "Authorization: Bearer $STUDENT_TOKEN")
# Get enrollments per-course
get_enr_id() {
  local course_id="$1"
  echo "$mine" | python -c "
import json,sys
data = json.load(sys.stdin)
for e in data:
    if e['course_id'] == '$course_id':
        print(e['id']); break
"
}
ENR_C1=$(get_enr_id "$ID1")
ENR_C2=$(get_enr_id "$ID2")
ENR_C4=$(get_enr_id "$ID4")
echo "enrollments: c1=$ENR_C1 c2=$ENR_C2 c4=$ENR_C4"

post_grade() {
  local enr_id="$1" assignment_json="$2" points="$3" feedback="$4"
  local assignment_id=$(extract_id "$assignment_json")
  if [ -z "$assignment_id" ] || [ -z "$enr_id" ]; then
    echo "  skip: missing assignment_id ($assignment_id) or enrollment_id ($enr_id)"
    return
  fi
  curl -s -o /dev/null -X POST "$API/grades" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $INSTRUCTOR_TOKEN" \
    -d "{\"enrollment_id\":\"$enr_id\",\"assignment_id\":\"$assignment_id\",\"points\":$points,\"feedback\":\"$feedback\"}" || true
}

post_grade "$ENR_C1" "$A1A" 92 "Solid effort"
post_grade "$ENR_C1" "$A1B" 78 "Review big-O complexity"
post_grade "$ENR_C2" "$A2A" 45 "Great work on row reduction"
post_grade "$ENR_C2" "$A2B" 38 "Practice eigenvalue cases"
post_grade "$ENR_C4" "$A4A" 88 "Clear and concise"

echo "==> Done"
