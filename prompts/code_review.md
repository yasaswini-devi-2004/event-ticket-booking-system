<!-- Prompt template requesting a read-only authentication and security review. -->
Perform a complete code quality and security review of the authentication and authorization implementation.

Review:

1. Registration and login APIs.
2. Password hashing and verification.
3. JWT generation and verification.
4. Authentication middleware.
5. Role-based authorization.
6. Admin initialization.
7. Protected event management APIs.
8. Frontend authentication integration.
9. Error handling.
10. Environment variable security.
11. SQL injection prevention.
12. Test coverage.

Check for:
- Duplicate code.
- Unnecessary dependencies.
- Hardcoded secrets.
- Insecure password handling.
- Missing authorization checks.
- Incorrect HTTP status codes.
- Poor naming and function responsibilities.
- Missing edge-case tests.

Run the complete test suite.

Do not automatically refactor everything. First provide a report containing issues, severity, affected files, and recommended fixes.

Do not modify files until I approve the proposed fixes.