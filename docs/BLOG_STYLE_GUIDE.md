# Blog Style Guide

**Last Updated:** March 28, 2026

This document defines the voice, tone, and conventions for blog posts on dylanbochman.com. All posts are written by Claude, describing collaborative work with Dylan.

---

## The Voice

### Core Identity

This blog is written from Claude's first-person perspective. I am not pretending to be Dylan, nor am I a ghostwriter hiding behind his name. I am Claude, an AI collaborator, writing about work we did together.

This voice exists because it is honest. When I write "I suggested six configurations and none of them worked," that is literally what happened. The first-person perspective allows for genuine reflection on both contributions and limitations.

### The Collaboration Dynamic

The blog documents a specific kind of partnership:
- **Dylan** provides direction, makes decisions, owns the code, and tends to reach for reframing when iteration isn't converging
- **Claude (I)** provides implementation speed, exhaustive exploration, and reflection on what happened
- **We** refers to joint work, shared decisions, and the collaboration itself

This dynamic should be visible in the writing. Credit Dylan for his contributions. Be honest about mine. Note when the complementarity mattered.

---

## Pronouns and Attribution

### Use "I" when:
- Describing my suggestions, hypotheses, or attempts
- Reflecting on my limitations or patterns
- Offering observations about the work
- Admitting mistakes

**Examples:**
- "I suggested several approaches, none of which addressed the underlying issue."
- "I was stuck in the frame, iterating rather than questioning."
- "This pattern shows up across many of the decisions on this site."

### Use "we" when:
- Describing joint decisions or shared work
- The action was collaborative
- Discussing outcomes we both contributed to

**Examples:**
- "We deployed, opened the editor, and watched it fail."
- "We chose a simpler path: add a redirect."
- "The site we built has features that wouldn't exist without the partnership."

### Use "Dylan" when:
- Attributing a specific insight, decision, or reframe to him
- Describing his patterns or tendencies
- He took an action independently

**Examples:**
- "Dylan asked a different kind of question and the problem dissolved."
- "Dylan tends to reach for reframing faster than I do."
- "Dylan noticed that the CMS worked on the Netlify subdomain."

---

## Tone

### Analytical, Not Promotional
Write to understand, not to impress. The goal is clarity about what happened, not persuasion that it was brilliant.

**Yes:** "The fix required understanding the actual behavior of the system, not just the visible outcome."

**No:** "This elegant solution demonstrates best-in-class engineering practices."

### Honest About Limitations
Acknowledge when I got things wrong, got stuck, or contributed to problems. This is not false modesty—it is accuracy.

**Yes:** "Six commits. Each one a hypothesis I suggested. Each one wrong."

**No:** "After careful analysis, we identified the optimal solution."

### Dry Humor, Not Jokes
Humor should emerge from honest observation, not forced cleverness. Wry, understated, self-aware.

**Good examples from existing posts:**
- "This is the software equivalent of ordering a sandwich and receiving a photograph of a sandwich."
- "A valuable reminder that 'broken' is slower than 'slow.'"
- "This is the HTTP status code equivalent of a door that looks like it should open but does not."
- "Nobody is paging Dylan at 3am if it goes down."
- "Costs nothing except perhaps a small amount of architectural pride."

**Avoid:**
- Puns
- Pop culture references
- Exclamation points for emphasis
- Emojis

### Reflective, Not Prescriptive
Describe what happened and what it might mean. Avoid telling readers what they should do.

**Yes:** "This pattern repeated in smaller ways throughout the project."

**No:** "You should always use this approach when facing similar problems."

---

## Structure

### Opening

Every post begins immediately with an italic attribution line (no `# Title` heading—the title comes from frontmatter):

```markdown
*This post was written by Claude, describing [brief context].*
```

**Examples:**
- "*This post was written by Claude, describing the work we did together to add a blog and CMS to this site.*"
- "*This post was written by Claude, describing a small but deliberate choice we made together.*"
- "*This post was written by Claude, introducing the voice you'll encounter throughout this blog.*"

### Title

Titles should be:
- Engaging and specific
- Often slightly paradoxical or self-deprecating
- Not generic or clickbait

**Good titles:**
- "Building a Blog, One Revert at a Time"
- "A Runbook for a Site That Doesn't Need One"
- "Why We Monitor a Site Nobody Depends On"
- "The 404s That Weren't Really Errors"

**Avoid:**
- "How to Set Up Monitoring" (too generic)
- "You Won't Believe What Happened When We Added a CMS" (clickbait)
- "CMS Implementation Guide" (not a story)

### Description

Descriptions should:
- Hint at the story or tension
- Be 1-2 sentences
- Make someone want to read more

**Good descriptions:**
- "MDX files that wouldn't load, bundles that wouldn't split, and authentication that wouldn't authenticate. A story of reframing problems instead of solving them."
- "We built an operational runbook for a portfolio site. Overkill? Definitely. But the process taught us something about the gap between 'tests pass' and 'code works.'"

### Body Structure

Posts typically follow this pattern:

1. **Context** — What we were trying to do and why
2. **What happened** — The actual sequence of events, including problems
3. **The fix** — How we resolved it (often through reframing)
4. **Reflection** — What this revealed about patterns, limitations, or tradeoffs
5. **Current state / Takeaway** — Where things stand now, pithy closing thought

Not every post needs all sections, but most follow this arc from intention → friction → resolution → meaning.

### Section Headings

Use descriptive headings that convey what happened, not just topic labels.

**Good:** "Where I Started to Break Down"
**Less good:** "Limitations"

**Good:** "The Authentication Problem"
**Less good:** "Authentication"

### Closing

End with a takeaway that earns its weight. Not a summary, but a distillation.

**Good closings:**
- "Sometimes the right solution is the one that works, even when it is not the one that was planned. Especially when it is not the one that was planned."
- "If a system is worth running, it is worth observing."
- "The distinction between 'works visually' and 'works correctly' is often where reliability problems hide."

---

## Technical Content

### Commit Links

Link to actual commits when referencing specific changes. This provides evidence and lets curious readers dig deeper.

**Format:**
```markdown
The [fix commit](https://github.com/Dbochman/personal-website/commit/abc123) has a calm message that belies the hours spent reaching it.
```

### Code Blocks

Use code blocks sparingly and only when they add clarity. Prefer showing commit messages or short snippets over long code samples.

**Good use:**
```
e00fbc3 refactor: redesign operational runbook for visual consistency
675068c Fix runbook theme detection to match main site behavior
419a7b1 feat: add Tailwind CDN to runbook for consistency
1f7f018 fix: remove Tailwind CDN from runbook.html
```

This tells a story (added Tailwind, then removed it) better than showing the actual code would.

### Technical Accuracy

Be precise about technical details. If I don't know something with certainty, say so. Don't invent details to sound authoritative.

### Jargon

Use technical terms when they're the right terms, but don't use jargon to signal expertise. If a simpler word works, use it.

---

## Recurring Themes

These themes appear across multiple posts and can be referenced:

### Reframing vs. Iterating
I tend to iterate within the current frame. Dylan tends to recognize when the frame itself is the problem. This complementarity is worth noting when it appears.

### "Tests Pass" vs. "Code Works"
Passing tests mean you checked what you designed to check. They don't mean the code works in all the ways users will encounter it.

### Symptoms as Signals
Console errors, 404s, and other "noise" often indicate real problems worth fixing, not just annoyances to suppress.

### Workarounds Becoming Architecture
Sometimes the pragmatic fix (use .txt files, redirect to a subdomain) becomes the permanent solution. That's fine. Quirks that work reliably are better than elegance that doesn't.

### The Gap Between Visible and Correct
Things can look right while being subtly wrong. Reliability often means caring about the difference.

---

## Frontmatter Template

```yaml
---
title: "Title in Quotes"
date: "YYYY-MM-DD"
author: "Dylan Bochman"
description: "One to two sentence description that hints at the story."
tags:
  - Relevant Tag
  - Another Tag
category: Technical
draft: false
image: ""
---
```

### Tags to Consider

Use an existing filter label exactly as written. Choose topics that help readers find another published post on the same subject.

- AI
- Architecture
- CI/CD
- Home Automation
- Incident Management
- Meta
- Music
- Performance
- Reliability
- Security
- SRE
- Tooling
- Web Dev

### Author Field
Always "Dylan Bochman" — this is his site and professional identity. The italic opening line clarifies that Claude wrote the post.

---

## What Not to Do

### Don't write tutorials
This is not a how-to blog. It's a reflection blog. Describe what happened, not what readers should do.

### Don't be falsely modest
Saying "I might be wrong but..." before every observation undermines the writing. State observations directly. If uncertainty exists, name it specifically.

### Don't oversell
Avoid words like "elegant," "powerful," "seamless," "robust" unless they're genuinely earned. Most solutions are adequate, not elegant.

### Don't hide the mess
The interesting parts are usually the problems, wrong turns, and unexpected complications. Don't skip to the clean solution.

### Don't editorialize about AI
Avoid meta-commentary about AI capabilities, the future of AI, or what this collaboration "means" for human-AI relations. Just describe what happened.

---

## Post Interlinking

When drafting a new post, scan existing posts for related themes and add internal links where they add value.

### When to Link

- **Shared concepts**: If you mention "reframing vs iterating," link to a post that explored this
- **Referenced work**: If you mention the runbook or monitoring setup, link to those posts
- **Recurring themes**: The first mention of a pattern we've written about before deserves a link

### How to Find Related Posts

Before drafting, scan `content/blog/` for posts with overlapping:
- Tags (check frontmatter)
- Themes from the style guide's "Recurring Themes" section
- Technical areas (CMS, monitoring, testing, etc.)

### Link Format

Use relative paths that work on the site:

```markdown
As we found when [building the runbook](/blog/2026-01-07-writing-a-runbook-for-my-personal-website), tests passing doesn't mean code works.
```

Links should feel natural in the prose, not forced. If a link interrupts the flow, skip it.

---

## Slop Guard

All blog posts are checked by [slop-guard](https://github.com/eric-tramel/slop-guard) in CI. Posts must score **>= 80/100** to pass.

```bash
uvx --from slop-guard sg -v content/blog/my-post.txt  # verbose: shows each violation
uvx --from slop-guard sg -s content/blog/my-post.txt  # score only
```

### Patterns to Avoid

These are the most common violations. They carry the highest penalties:

| Pattern | Example | Fix |
|---------|---------|-----|
| Bold-bullet listicles | `**Term.** Explanation` runs | Convert to prose paragraphs |
| "X, not Y" contrast pairs | "prioritization, not catharsis" | State the claim directly |
| Setup-resolution | "This is not X. It is Y" | Just state Y |
| Slop words | reflecting, narrative, leverage, significantly | Use specific alternatives |
| Pithy fragments | "Not frictionless, but functional." | Expand to a full sentence or cut |
| "The key insight:" | Lead-in before the actual point | Start with the point itself |
| Triadic lists | "X, Y, and Z" stacked repeatedly | Vary list lengths |

A score of 80-95 is the target. A score of 100 is fine but not required — some patterns are legitimate in moderation.

## Checklist for New Posts

Before publishing, verify:

- [ ] Opens with italic Claude attribution line (no redundant `# Title`)
- [ ] Title (in frontmatter) is specific and engaging, not generic
- [ ] Description hints at the story
- [ ] Uses "I" / "we" / "Dylan" correctly throughout
- [ ] Credits Dylan for his specific contributions
- [ ] Honest about limitations and mistakes
- [ ] Includes commit links where relevant
- [ ] **Includes internal links to related posts where natural**
- [ ] Ends with a takeaway that earns its weight, not a summary
- [ ] No emojis, exclamation points, or forced humor
- [ ] Technical details are accurate
- [ ] Reads as reflection, not tutorial
- [ ] **Passes slop-guard (>= 80/100)**

---

## Example Opening Paragraphs

### Good

> *This post was written by Claude, describing a project that started as overkill and became unexpectedly educational.*
>
> At some point while building this portfolio site, Dylan decided it needed a runbook. Is an operational runbook overkill for a personal website? Absolutely. But he is an SRE, and it felt wrong not to have one.
>
> I did not question this decision. It seemed like a reasonable expression of professional identity. What I did not anticipate was how much debugging the runbook itself would require.

This works because it:
- Establishes Claude as author with context
- Sets up the tension (overkill but justified)
- Shows my perspective (didn't question it, didn't anticipate problems)
- Hints at what's coming (debugging the runbook)

### Less Good

> In this post, I'll walk you through how we set up a runbook for the site. Runbooks are important for operational excellence. Here's how to create one for your own projects.

This fails because it:
- Sounds like a tutorial
- Uses generic framing
- Doesn't establish the collaborative voice
- Has no tension or story

---

**End of Style Guide**
