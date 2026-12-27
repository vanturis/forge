import { Component, createRef, type ReactNode } from "react";
import { canMorph, glideFrom, placesOf } from "@/lib/page-morph";

const OUT_MS = 170;
/** The gap closes once the row is mostly gone, so the rows do not run through its words. */
const CLOSE_AFTER_MS = 80;
/** Surfaces whose color depends on the pointer; the picture is not under it. */
const SURFACES = "[data-session-tab], [data-new-session]";
const MARKS = ["data-glide", "data-session-tab", "data-new-session", "data-thing", "data-project-group", "role", "id"];

interface Props {
  /** `data-glide` keys of everything shown, in order; only when they change is anything measured */
  order: readonly string[];
  children: ReactNode;
}

interface Before {
  places: Map<string, DOMRect>;
  leaving: { picture: HTMLElement; box: DOMRect }[];
}

/** What stays on screen for a moment after React has removed the row: a picture nobody can reach. */
function pictureOf(row: HTMLElement): HTMLElement {
  const picture = row.cloneNode(true) as HTMLElement;
  const copies = picture.querySelectorAll<HTMLElement>(SURFACES);
  row.querySelectorAll<HTMLElement>(SURFACES).forEach((el, i) => {
    copies[i]!.style.backgroundColor = getComputedStyle(el).backgroundColor;
  });
  for (const el of [picture, ...picture.querySelectorAll("*")]) for (const mark of MARKS) el.removeAttribute(mark);
  return picture;
}

/**
 * A list whose rows (`data-glide`) fade out when they go, whoever removed them, while the rest closes the gap.
 * A class, because only getSnapshotBeforeUpdate sees the rows before React takes them out.
 */
export class LeavingRows extends Component<Props> {
  private readonly area = createRef<HTMLDivElement>();
  private readonly layer = createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate(prev: Props): Before | null {
    const area = this.area.current;
    const { order } = this.props;
    if (!area || !prev.order.length || (prev.order.length === order.length && prev.order.every((key, i) => key === order[i])) || !canMorph()) return null;
    const stays = new Set(order);
    const gone = [...area.querySelectorAll<HTMLElement>("[data-glide]")].filter((el) => !stays.has(el.dataset.glide!));
    const leaving = gone
      // A project takes its sessions along; what breaks into pixels does not fade as well.
      .filter((el) => !gone.some((other) => other !== el && other.contains(el)) && !el.querySelector("[data-shatters]"))
      .map((el) => ({ picture: pictureOf(el), box: el.getBoundingClientRect() }));
    return { places: placesOf(area), leaving };
  }

  override componentDidUpdate(_props: Props, _state: unknown, before: Before | null) {
    const area = this.area.current;
    const layer = this.layer.current;
    if (!before || !area || !layer) return;
    const origin = layer.getBoundingClientRect();
    for (const { picture, box } of before.leaving) {
      Object.assign(picture.style, { position: "absolute", left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`, width: `${box.width}px`, height: `${box.height}px` });
      layer.append(picture);
      picture.animate({ opacity: [1, 0], transform: ["none", "translateX(-10px)"] }, { duration: OUT_MS, easing: "ease-out", fill: "forwards" }).onfinish = () => picture.remove();
    }
    glideFrom(area, before.places, { delay: before.leaving.length ? CLOSE_AFTER_MS : 0, reshape: false });
  }

  override render() {
    return (
      <div ref={this.area} className="relative">
        <div ref={this.layer} aria-hidden inert className="leaving-rows pointer-events-none absolute inset-0" />
        {this.props.children}
      </div>
    );
  }
}
