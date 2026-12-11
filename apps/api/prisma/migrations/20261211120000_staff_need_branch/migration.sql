-- SRS §11: staff rows must have a branch (enforced by the database)
ALTER TABLE "User" ADD CONSTRAINT "User_staff_has_branch"
  CHECK ("role" NOT IN ('BRANCH_STAFF', 'BRANCH_MANAGER') OR "branchId" IS NOT NULL);
