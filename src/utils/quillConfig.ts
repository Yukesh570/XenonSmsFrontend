/**
 * Shared Quill clipboard configuration that strips pasted text `color` and
 * `background` inline styles so text copied from external dark/light-theme
 * sites adapts to the current theme instead of becoming invisible.
 */
export const quillClipboard = {
  matchers: [
    [
      Node.ELEMENT_NODE,
      (_node: Node, delta: { ops?: Array<{ attributes?: Record<string, unknown> }> }) => {
        if (delta?.ops) {
          delta.ops = delta.ops.map((op) => {
            if (op.attributes && ("color" in op.attributes || "background" in op.attributes)) {
              const { color: _color, background: _background, ...rest } = op.attributes;
              return Object.keys(rest).length > 0 ? { ...op, attributes: rest } : { ...op, attributes: undefined };
            }
            return op;
          });
        }
        return delta;
      },
    ],
  ],
};
