<!-- Prompt template for planning and implementing a test-driven registration form. -->
I am developing an Event Ticket Booking System for an Incubyte assessment using React and JavaScript.

I want to implement a user registration page using Test-Driven Development.

The registration form should contain:
1. Name
2. Email
3. Password
4. Confirm Password
5. Register button

Requirements:
- All fields are required.
- Email must have a valid format.
- Password must meet a reasonable minimum strength requirement.
- Confirm password must match password.
- Show appropriate validation errors.
- Display a success message after successful registration.

I am using Vitest and React Testing Library.

First, identify all the positive and negative test cases.

Do not create or modify any files.
Do not generate the implementation code yet.
Explain why each test case is important.


**********Pass Test Cases***********

I have written the registration tests first, and they are currently failing because the component has not been implemented.

Now implement:

src/components/RegistrationForm.jsx

Requirements:
- Make all the existing tests pass.
- Use functional components and React hooks only when needed.
- Use controlled form inputs.
- Validate required fields, email format and password confirmation.
- Display meaningful validation errors.
- Accept an onRegister callback as a prop.
- Keep the component simple and maintainable.
- Do not modify the test file.
- Do not introduce unnecessary dependencies.

Explain the implementation and how it satisfies each test.