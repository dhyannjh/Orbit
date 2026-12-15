# AGENTS.md

# Project: Orbit
**A science-focused study and revision platform**

## 1. Project Vision

Orbit is a modern, user-friendly study application centred around flashcards and spaced repetition.

Its initial target audience is Indian students preparing for JEE and school examinations, but the architecture should support science education across different academic levels.

The application should be useful to:
- Class 9 and 10 students building academic foundations.
- Class 11 and 12 students preparing for board examinations.
- JEE and other competitive examination aspirants.
- Students studying science at higher academic levels.

The goal is to combine the effectiveness of Anki with a significantly more intuitive and accessible user experience.

**Core philosophy:**
- Flashcards are the primary feature.
- Spaced repetition is fundamental.
- Scientific accuracy is essential.
- AI should assist learning, not replace it.
- The interface should be simple without sacrificing functionality.
- The application should remain free to use.

## 2. Core Features

### Primary: Flashcard System
- Create, edit and delete flashcards.
- Organise cards into decks.
- Support multiple card types:
  - Basic question and answer.
  - Multiple-choice questions (MCQs).
  - Cloze deletion (fill in the blanks).
  - Numerical answer cards.
  - Image-based cards.
- Cards Should support Images, Graphs and eventually even small simulations in them to make studies more interactive
- Support mathematical notation and scientific equations.
- Implement a reliable spaced repetition algorithm.
- Provide a daily review queue.
- Allow users to rate their recall difficulty.

### Secondary: Study Organisation
- Organise content by:
  - Education level.
  - Examination.
  - Subject.
  - Chapter.
  - Topic.
- Track learning and revision progress.
- Support user-created and shared decks in future versions.

### Future: AI Study Assistant
- Upload PDFs and other study materials.
- Extract relevant educational content.
- Generate flashcards automatically.
- Generate MCQs and numerical questions.
- Allow users to review and edit generated cards before saving.
- Maintain references to the original source material.

AI functionality must be optional.

### Future: Scientific Tools
- Mathematical equation rendering.
- Numerical answer evaluation.
- Support for scientific notation.
- More advanced mathematical evaluation where appropriate.

## 3. Technology Stack

Preferred technologies:

| Component | Technology |
|---|---|
| Frontend | React |
| Language | TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Database (future) | PostgreSQL / Supabase |
| Equation rendering | KaTeX |
| Charts | Recharts |
| Hosting (future) | Vercel |
| AI (future) | Gemini API |

Prefer free and open-source technologies.

Avoid introducing paid dependencies or services.

The initial application should work without requiring an account, external API or backend.

Use local persistence initially. Design the architecture so cloud synchronisation can be introduced later.

## 4. Architecture Principles

Maintain a modular, maintainable architecture.

Separate the following concerns:

- UI components.
- Flashcard and deck management.
- Spaced repetition logic.
- Data persistence.
- Mathematical rendering and evaluation.
- Curriculum organisation.
- AI integrations.

Important architectural decisions:

1. Keep the flashcard engine independent of any specific examination or curriculum.
2. Do not hardcode JEE-specific assumptions into core application logic.
3. Use reusable components for different card types.
4. Keep scheduling logic independent of the UI.
5. Use TypeScript types and interfaces consistently.
6. Avoid unnecessary dependencies.
7. Prefer simple solutions over premature abstraction.

The application should eventually support multiple curricula without requiring major architectural changes.

## 5. Development Priorities

Follow this order unless explicitly instructed otherwise. Do not proceed with anything unless told to either, although keep reminding what to do next. 

### Phase 1: Flashcard Foundation
- Establish the React and TypeScript application.
- Build the basic application layout.
- Implement deck creation and management.
- Implement basic flashcard creation and editing.
- Build the card review interface.
- Implement local persistence.

### Phase 2: Spaced Repetition
- Implement a reliable scheduling algorithm.
- Add Again, Hard, Good and Easy ratings.
- Calculate upcoming review dates.
- Create a daily review queue.
- Track review history.

Research existing spaced repetition algorithms before implementing one. Keep the scheduler modular so it can be upgraded later.

### Phase 3: Advanced Cards
- MCQ cards.
- Cloze cards.
- Numerical cards.
- Image-based cards.
- KaTeX equation rendering.

### Phase 4: Study Organisation
- Subjects and chapters.
- Education levels and examinations.
- Progress tracking.
- Study statistics.

### Phase 5: AI and Cloud Features
- User authentication.
- Cloud storage and synchronisation.
- PDF processing.
- AI-generated flashcards.
- Shared decks.

Do not implement future phases prematurely.

## 6. UI / UX Guidelines

The application should feel like a polished, modern educational product.

Design principles:
- Minimal and uncluttered interfaces.
- Clear visual hierarchy.
- Consistent spacing and typography.
- Intuitive navigation.
- Responsive layouts.
- Accessible colour contrast.
- Smooth but restrained animations.
- Clear feedback for user interactions.
- Colour palette: #D6C3C9, #B49082, #98473E, #A37C40, #07090F, and #0D0F15.
- Keep the application background dark using #07090F and #0D0F15. Use #D6C3C9 for readable light surfaces and text, #B49082 for secondary text and detail, #98473E and #A37C40 for distinct accents, and distribute palette colours across the interface while maintaining strong text contrast. Do not introduce colours outside this palette.

Avoid:
- Excessive gradients.
- Unnecessary animations.
- Overloaded dashboards.
- Complicated navigation.
- Excessive configuration menus.
- Interfaces that imitate Anki's older visual design.

The most important interaction is reviewing a flashcard. It should be fast, focused and distraction-free.

## 7. Coding Standards

- Use TypeScript rather than plain JavaScript.
- Prefer functional React components and hooks.
- Use meaningful variable and function names.
- Keep components reasonably small.
- Avoid duplicating logic.
- Handle errors explicitly.
- Validate user input.
- Avoid unnecessary abstractions.
- Comment complex algorithms, not obvious code.
- Keep dependencies minimal.

Testing:
- Write unit tests for important business logic.
- Prioritise tests for spaced repetition and answer evaluation.
- Test persistence and data integrity.
- Ensure existing tests pass before considering a feature complete.

Do not silently remove or weaken existing tests.

## 8. Development Workflow for Codex

Before implementing a task:

1. Inspect the existing project structure.
2. Understand the current implementation.
3. Identify the files and components affected.
4. Propose a concise implementation plan.
5. Implement incrementally.
6. Run relevant tests and checks.
7. Report what changed and any remaining issues.

Important:
- Do not rewrite working code unnecessarily.
- Do not introduce large architectural changes without justification.
- Do not implement features that were not requested.
- Do not assume an API or dependency exists without checking.
- Do not fabricate test results.
- Explain important architectural decisions.

When a task is ambiguous, clarify before making major assumptions.

## 9. Current Development Objective

The immediate objective is to establish the project foundation and build the first usable version of the flashcard application.

Start with:

1. Inspect the repository.
2. Establish the React + TypeScript + Vite setup if it does not already exist.
3. Establish a clean project structure.
----- DO THE REST LATER WITH MY CONSENT -----
5. Create the main application layout and navigation.
6. Implement deck creation and basic flashcard management.
7. Implement local persistence.
8. Build a functional flashcard review experience.

Do not implement AI, authentication, cloud synchronisation or advanced analytics yet.

The first milestone is a fully functional local flashcard application with a clean and intuitive interface.

**Remember: Build a reliable study application first. Expand it into a complete learning platform gradually.**
