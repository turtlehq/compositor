// Markdown for test/markdown.test.mjs and the app in MarkdownApp.svelte.
export const SAMPLE = `# Plan for **today**

A paragraph with *emphasis*, **strong**, ~~gone~~, \`inline <code>\` and a [link](https://example.com "t").
snake_case_name stays & so does 2 * 3 * 4. See https://svelte.dev/docs.

1. First
   - nested **bold**
   - [x] done
   - [ ] open

   \`\`\`js
   const a = 1 < 2 && "x";
   \`\`\`
2. Second

> A quote
>
> - one
> - two

| Name | Size |
|:-----|-----:|
| \`a\`  | **1** |
| b \\| c | 2 |

Setext
------

---

~~~
unclosed *marks* stay

  indented
~~~
Last line, 日本語 and 👩‍👩‍👧.
`;

export const LONG = Array.from({ length: 30 }, () => SAMPLE).join('\n\n');
