import { HttpStatus } from '@nestjs/common';

import {
  extractEmbeddedAssetIds,
  isSafeHttpUrl,
  validatePageDocument,
} from './page-document.validator';

describe('page-document.validator', () => {
  it('accepts valid Tiptap JSON documents with formatting marks, headings, lists, links, and tables', () => {
    const valid = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'heading',
          attrs: { level: 2, textAlign: 'center' },
          content: [{ type: 'text', text: 'Lecture Notes' }],
        },
        {
          type: 'paragraph',
          attrs: { textAlign: 'left' },
          content: [
            {
              type: 'text',
              text: 'Important',
              marks: [
                { type: 'bold' },
                { type: 'italic' },
                { type: 'underline' },
                { type: 'strike' },
                {
                  type: 'textStyle',
                  attrs: { color: '#047857', fontSize: '18px', fontFamily: 'Georgia, serif' },
                },
                { type: 'highlight', attrs: { color: '#fef08a' } },
              ],
            },
            {
              type: 'text',
              text: ' ref',
              marks: [{ type: 'link', attrs: { href: 'https://example.com/notes' } }],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item 1' }] }],
            },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Col' }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const result = validatePageDocument(valid);
    expect(result.type).toBe('doc');
    expect(result.version).toBe(1);
    expect(Array.isArray(result.content)).toBe(true);
  });

  it('preserves legacy Prompt 08 template-section documents', () => {
    const legacy = {
      type: 'doc',
      version: 1,
      content: [
        { id: 'body', kind: 'columns', label: 'Cornell Layout', columns: ['Cues', 'Notes'] },
        { id: 'summary', kind: 'region', label: 'Summary' },
      ],
    };
    const result = validatePageDocument(legacy);
    expect(result.content).toHaveLength(2);
  });

  it('rejects malformed documents, unsupported nodes/marks, and invalid heading/align attrs', () => {
    expect(() => validatePageDocument(null)).toThrow(/JSON object/i);
    expect(() => validatePageDocument({ type: 'paragraph', content: [] })).toThrow(/doc/i);
    expect(() => validatePageDocument({ type: 'doc', content: 'bad' })).toThrow(/array/i);

    expect(() =>
      validatePageDocument({ type: 'doc', version: 1, content: [{ type: 'script', content: [] }] }),
    ).toThrow(/Unsupported node type/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'x', marks: [{ type: 'rawHtml' }] }],
          },
        ],
      }),
    ).toThrow(/Unsupported mark type/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'heading', attrs: { level: 9 }, content: [] }],
      }),
    ).toThrow(/Heading level/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'paragraph', attrs: { textAlign: 'diagonal' }, content: [] }],
      }),
    ).toThrow(/textAlign/i);
  });

  it('allows only http/https link URLs and rejects unsafe schemes', () => {
    expect(isSafeHttpUrl('https://example.com')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:3000/docs')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('vbscript:msgbox(1)')).toBe(false);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Click',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
              },
            ],
          },
        ],
      }),
    ).toThrow(/http/i);
  });

  it('rejects oversized style values and throws BAD_REQUEST', () => {
    try {
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'bad',
                marks: [{ type: 'textStyle', attrs: { color: 'url(evil)' } }],
              },
            ],
          },
        ],
      });
      throw new Error('Should have thrown');
    } catch (err) {
      expect(err).toMatchObject({ status: HttpStatus.BAD_REQUEST });
    }
  });

  it('rejects legacy section nodes with extra/unvalidated fields or invalid entries', () => {
    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            id: 'sec-1',
            kind: 'region',
            label: 'Notes',
            evilPayload: { nested: '<script>alert(1)</script>' },
          },
        ],
      }),
    ).toThrow(/Unsupported attribute "evilPayload"/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ id: 'sec-1', kind: 'checklist', label: 'Tasks', items: [123] }],
      }),
    ).toThrow(/invalid entry/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ id: '', kind: 'region', label: 'Bad ID' }],
      }),
    ).toThrow(/id/i);
  });

  it('validates allowlisted node and mark attributes and rejects unknown or malformed attrs', () => {
    // Valid Prompt 09 link, table, orderedList, and codeBlock attrs
    expect(
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'orderedList',
            attrs: { start: 3, type: '1' },
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      {
                        type: 'text',
                        text: 'Link',
                        marks: [
                          {
                            type: 'link',
                            attrs: {
                              href: 'https://example.com',
                              target: '_blank',
                              rel: 'noopener noreferrer nofollow',
                              class: 'souvenir-editor-link',
                            },
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'typescript' },
            content: [{ type: 'text', text: 'const x = 1;' }],
          },
          {
            type: 'table',
            attrs: { class: 'souvenir-editor-table' },
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    attrs: { colspan: 2, rowspan: 1, colwidth: [120, null] },
                    content: [{ type: 'paragraph', content: [] }],
                  },
                ],
              },
            ],
          },
        ],
      }).type,
    ).toBe('doc');

    // Reject unknown attributes on nodes and marks
    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'paragraph', attrs: { onclick: 'alert(1)' }, content: [] }],
      }),
    ).toThrow(/Unsupported attribute "onclick"/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'x', marks: [{ type: 'bold', attrs: { style: 'x' } }] },
            ],
          },
        ],
      }),
    ).toThrow(/Unsupported attribute "style"/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    attrs: { colspan: 99 },
                    content: [{ type: 'paragraph', content: [] }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toThrow(/colspan/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'codeBlock', attrs: { language: 'js" onload="x' }, content: [] }],
      }),
    ).toThrow(/language/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'x',
                marks: [{ type: 'link', attrs: { href: 'https://example.com', target: '_top' } }],
              },
            ],
          },
        ],
      }),
    ).toThrow(/target/i);
  });

  it('accepts Tiptap v3 table cell/header align attribute and rejects invalid align values', () => {
    const tiptapTableDoc = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  attrs: { colspan: 1, rowspan: 1, colwidth: null, align: null },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Name' }] }],
                },
                {
                  type: 'tableHeader',
                  attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'center' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Score' }] }],
                },
              ],
            },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'left' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Alice' }] }],
                },
                {
                  type: 'tableCell',
                  attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'right' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: '98' }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    expect(validatePageDocument(tiptapTableDoc).type).toBe('doc');

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableCell',
                    attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'diagonal' },
                    content: [{ type: 'paragraph', content: [] }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toThrow(/table cell align/i);
  });

  it('enforces maximum nesting depth', () => {
    let nested: Record<string, unknown> = { type: 'paragraph', content: [] };
    for (let i = 0; i < 30; i += 1) {
      nested = { type: 'blockquote', content: [nested] };
    }
    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [nested],
      }),
    ).toThrow(/depth/i);
  });

  it('validates taskList, nested taskItem, math nodes, codeBlock allowlist, mediaEmbed, pageBreak, and cell backgroundColor', () => {
    const assetId = '507f1f77bcf86cd799439011';
    const doc = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Parent task' }] },
                {
                  type: 'taskList',
                  content: [
                    {
                      type: 'taskItem',
                      attrs: { checked: false },
                      content: [
                        { type: 'paragraph', content: [{ type: 'text', text: 'Subtask' }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [{ type: 'inlineMath', attrs: { latex: 'E = mc^2' } }],
        },
        {
          type: 'blockMath',
          attrs: { latex: '\\sum_{i=1}^{n} x_i' },
        },
        {
          type: 'codeBlock',
          attrs: { language: 'typescript' },
          content: [{ type: 'text', text: 'const x: number = 42;' }],
        },
        {
          type: 'mediaEmbed',
          attrs: {
            assetId,
            src: 'https://res.cloudinary.com/demo/image/upload/sample.png',
            alt: 'Diagram',
            caption: 'Architecture',
            widthPercent: 75,
          },
        },
        {
          type: 'pageBreak',
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  attrs: { backgroundColor: '#dbeafe', align: 'center' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cell' }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const validated = validatePageDocument(doc);
    expect(validated.type).toBe('doc');
    expect(extractEmbeddedAssetIds(validated)).toEqual([assetId]);
  });

  it('rejects unsupported codeBlock languages, oversized math latex, and invalid mediaEmbed payloads', () => {
    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'codeBlock', attrs: { language: 'evil-lang' }, content: [] }],
      }),
    ).toThrow(/language/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [{ type: 'blockMath', attrs: { latex: 'x'.repeat(2100) } }],
      }),
    ).toThrow(/latex/i);

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'mediaEmbed',
            attrs: {
              assetId: '507f1f77bcf86cd799439011',
              src: 'javascript:alert(1)',
              widthPercent: 100,
            },
          },
        ],
      }),
    ).toThrow(/media/i);
  });

  it('validates non-destructive mediaEmbed transformation and layout attributes', () => {
    const valid = validatePageDocument({
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'mediaEmbed',
          attrs: {
            assetId: '507f1f77bcf86cd799439011',
            src: 'https://res.cloudinary.com/demo/image/upload/sample.png',
            widthPercent: 60,
            aspectLocked: true,
            rotation: 90,
            flipX: true,
            flipY: false,
            crop: { x: 10, y: 10, width: 80, height: 80 },
            opacity: 0.85,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: '#2563eb',
            shadow: 'md',
            layout: 'wrap-left',
            align: 'left',
          },
        },
      ],
    });
    expect(valid.type).toBe('doc');

    expect(() =>
      validatePageDocument({
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'mediaEmbed',
            attrs: {
              assetId: '507f1f77bcf86cd799439011',
              src: 'https://res.cloudinary.com/demo/image/upload/sample.png',
              opacity: 2,
            },
          },
        ],
      }),
    ).toThrow(/opacity/i);
  });
});
