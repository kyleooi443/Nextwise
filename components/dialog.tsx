import { useLayoutEffect, useRef, type ReactNode } from "react";

type DialogProps = {
  children: ReactNode;
  className: string;
  labelledBy: string;
  onDismiss: () => void;
};

export function Dialog({ children, className, labelledBy, onDismiss }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("input")?.focus();
    return () => dialog.close();
  }, []);

  return <dialog ref={ref} aria-labelledby={labelledBy} className={`surface ${className}`}
    onCancel={onDismiss}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onDismiss();
    }}>
    {children}
  </dialog>;
}
