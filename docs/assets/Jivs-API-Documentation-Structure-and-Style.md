# Jivs API Documentation Structure and Style

This guide describes the structure and writing patterns used by the user-facing Markdown in `docs/API/`. Apply it alongside the general [documentation authoring style](./Jivs-Documentation-Authoring-Style.md) and [ChatGPT writing guidance](./Jivs-Documentation-Writing-Guidance-for-ChatGPT.md).

The API guides help developers understand and use Jivs features. They can go deeper into configuration, options, and integration choices than Learning documents, but they are not a complete inventory of every class member. TypeDoc, generated from source comments, remains the detailed reference for API contracts and extension points.

API guides should still feel like they come from the author. Keep the explanations concise and direct, but do not turn them into dry reference prose; let the author's natural warmth and conversational phrasing come through where they fit.

## Follow the API area's navigation structure

The API documentation has three common levels:

- **API home** – [`docs/API/Home.md`](../API/Home.md) is the map to major Jivs concepts and cross-cutting topics. It uses architecture and configuration diagrams to show how the areas relate, then points to their guides.
- **Category home** – Pages such as [`Validators`](../API/Validators/Home.md), [`ValueHosts`](../API/ValueHosts/Home.md), and [`Conditions`](../API/Conditions/Home.md) introduce the category, establish its main terminology, and link to focused topics and relevant TypeDoc pages.
- **Topic guide** – Pages such as [Invoking Validation](../API/Validators/Invoking_Validation.md) and [Getting and Setting Values](../API/ValueHosts/Getting_and_Setting_Values.md) answer a practical question or explain a workflow.

Not every related guide is under `docs/API/`. For example, the [ValueHostsManager Configuration Guide](../ValueHostsManager_Configuration_Guide.md) covers a larger configuration workflow. Link to the existing home or guide that owns a subject instead of duplicating its material.

Use the common navigation links where they help readers continue: topic guides often link back to their category home and the API home. Keep links relative to the Markdown file that contains them, and use specific link text that explains where the link leads.

## Use the typical API page structure

Most API topic pages follow this order:

1. **Title** – A level-one heading that names the topic.
2. **Orienting introduction** – One or more paragraphs that explain what the page covers and when the information is useful.
3. **Content** – Sections that explain the feature, workflow, and relevant choices. Include code snippets and Mermaid diagrams when they help explain the topic or are requested.
4. **API References** – A section linking to relevant TypeDoc entries.
5. **Footer** – After a horizontal rule (`---`), add navigation in the form `Go to [name](location)`. Link to the category home and API home when they are useful next steps.

Treat this as the usual structure, not a reason to add unnecessary sections. Home and overview pages may adapt it to serve as navigation pages.

## Organize topic guides around a developer's task

Open with a concise explanation of what the feature does and when it matters. Establish any terminology or distinction the reader needs before introducing options and implementation details.

Organize the rest of the guide around the task or decision, not an exhaustive listing of class members. A useful flow is often:

1. Establish the use case and any prerequisites.
2. Show the common setup or operation.
3. Explain the choices that affect behavior.
4. Cover important alternatives, results, or failure cases.
5. Link to related guides and detailed API references.

This is a pattern, not a required template. A short page may need only an introduction, an example, and references. A multi-step integration guide may need more sections. Choose headings that describe the task, behavior, or API involved; use nested headings to make a long page scannable.

Group options by what they do, and explain them near the operation they affect. Use bullets for short descriptions and choices. Use a table when readers need to compare several items across the same attributes.

## Explain choices and boundaries

Many API topics involve a decision about which part of the work Jivs should handle. Make the alternatives concrete, explain when each applies, and show how they fit together. For example, [Getting and Setting Values](../API/ValueHosts/Getting_and_Setting_Values.md) distinguishes application-managed parsing and formatting from the corresponding Jivs features.

Show Jivs as part of an application, not as a requirement to replace existing infrastructure. When another application component can perform a task, explain the integration boundary and the relevant Jivs entry point. Describe custom classes, subclasses, or interface implementations when they are necessary for the topic; reserve exhaustive contracts and uncommon extension details for TypeDoc.

Use focused notes or blockquotes to call out a consequential constraint or a likely source of confusion. Do not turn every qualification into a callout.

## Use examples to make the API actionable

Use TypeScript examples for API configuration and use. Introduce the example with enough context to identify application-provided objects, setup assumptions, and the task it demonstrates. Keep each example focused; add a more complete scenario when the simple example would hide an important integration detail.

Normally omit import statements from examples so the reader can focus on the code being taught. IDEs can add the imports. Include them when the import itself is relevant to the topic, such as explaining where an API comes from. Omitting imports does not mean omitting setup or behavior needed to understand the example.

When a signature or type shape helps explain how to use an operation, show a small relevant excerpt and explain its meaning. Label a simplified shape as illustrative rather than presenting it as the full API contract. Avoid repeating a large interface when a link to TypeDoc is clearer.

Use code comments to explain non-obvious choices or identify application-owned behavior. Use prose around the code for the broader workflow, expected result, or alternatives. Use diagrams when they explain data flow, responsibilities, or relationships more clearly than prose alone.

## Use terminology and references consistently

Use the established Jivs names and capitalization. Format class, method, property, configuration, and type names as code, and use the domain terms consistently rather than varying them for style.

Link related API guides at the point where they help the reader continue. When a guide depends on an exact signature, type contract, or extension point, provide a relevant TypeDoc link, usually in an `API References` section near the end. Include references that serve the page rather than an indiscriminate list of nearby symbols.

## Verify the guide against Markdown and source

Before creating or reviewing an API guide, read the related Markdown and inspect the relevant source code. Verify names, signatures, defaults, behavior, and example assumptions against the source; use TypeDoc for detailed contracts. Keep the guide's purpose distinct: explain the task and choices in approachable prose, and leave exhaustive API details with the API reference.

Existing API pages vary in depth and formatting. Treat the patterns here as guidance, not a requirement to copy every existing choice. Preserve useful author voice, improve clarity, and correct technical inaccuracies rather than reproducing incidental inconsistencies.

## Final check

- Does the opening tell readers what the guide helps them do?
- Is the page organized around a concept, task, or meaningful decision?
- Are prerequisites and important alternatives clear?
- Do examples include enough context to be useful without unrelated setup?
- Are longer lists or options grouped for scanning?
- Do internal and TypeDoc links lead to the next useful detail?
- Have behavior and examples been checked against the source?
- Does the page leave exhaustive API contracts to TypeDoc?
