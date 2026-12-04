import { useLayoutEffect, useRef } from 'react';

// A native modal dialog: focus moves in, cannot tab out behind it, and returns to the opener on close.
export function useModalDialog() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return ref;
}

// Props for a <dialog>: Escape or a click on its backdrop closes it. The target check ignores the `cancel`
// event a file input bubbles up when its picker is dismissed, and clicks on the content.
export const dismissProps = (close) => ({
  onCancel: (event) => { if (event.target === event.currentTarget) { event.preventDefault(); close(); } },
  onMouseDown: (event) => { if (event.target === event.currentTarget) close(); },
});

export function Modal({ title, onClose, children }) {
  const ref = useModalDialog();
  return <dialog className="modal" ref={ref} aria-label={title} {...dismissProps(onClose)}>
    <div className="modal-body"><h2>{title}</h2>{children}</div>
  </dialog>;
}
