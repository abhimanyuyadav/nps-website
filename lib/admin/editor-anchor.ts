// These sections can mount after staff permissions or editor data finish loading.
export function scrollToLinkedEditor(element: HTMLElement | null) {
  if (element?.id && window.location.hash === "#" + element.id) {
    element.scrollIntoView?.({ block: "start" });
  }
}
