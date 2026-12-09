import {
  createChange,
  createReorder,
  definePrimitive,
  type ChangeDetails,
  type ReorderDraft,
  type ReorderReason,
} from "@ui-sdk/core";

export type QueueOrderOptions = {
  /** Track ids in the order they will play. */
  value?: string[];
  onValueChange?: (value: string[], details: ChangeDetails<ReorderReason>) => void;
  /** Names each track for screen readers. */
  label?: (id: string) => string | undefined;
};

/**
 * "À suivre": a list of tracks moved by their grip, with the pointer or the keyboard (Space
 * picks a track up, the arrows move it, Space drops it, Escape puts it back).
 */
export const queueOrder = definePrimitive({
  name: "queue-order",
  options: { value: "list", onValueChange: "callback", label: "callback" },
  controlled: ["value"],
  state: (options: QueueOrderOptions) => ({
    value: options.value ?? [],
    moving: null as ReorderDraft | null,
  }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    return {
      reorder: createReorder(context, {
        slot: "item",
        key: "value",
        draft: "moving",
        set: (value, details) => change("value", value, details),
        label: (id) => context.options().label?.(id),
        message: (message) => {
          const name = message.count > 1 ? `${message.count} morceaux` : message.label;
          if (message.type === "grab")
            return `${name} pris, place ${message.position} sur ${message.total}.`;
          if (message.type === "move")
            return `${name}, place ${message.position} sur ${message.total}.`;
          if (message.type === "drop") return `${name} posé à la place ${message.position}.`;
          return `${name} remis à sa place.`;
        },
      }),
    };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      role: "list",
      // While a track moves, the list shows where it would land.
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
    }),
    item: slot<{ value: string }>({
      props: { value: "string" },
      role: "listitem",
      attrs: (state, part) => ({
        "data-moving": part.api.reorder.moving(state, part.key) ? "" : undefined,
        "data-dragging": part.api.reorder.dragging(state, part.key) ? "" : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({ type: "button", style: "touch-action:none" }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
    }),
  }),
});
