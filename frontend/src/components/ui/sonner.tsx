"use client";

import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-white group-[.toaster]:text-foreground group-[.toaster]:border-gray-200 group-[.toaster]:shadow-lg group-[.toaster]:rounded-xl",
          title: "group-[.toast]:font-display group-[.toast]:font-semibold group-[.toast]:tracking-wide",
          description: "group-[.toast]:text-muted-foreground group-[.toast]:text-sm",
          actionButton:
            "group-[.toast]:!bg-gradient-to-r group-[.toast]:!from-cyan-500 group-[.toast]:!to-blue-500 group-[.toast]:!text-white group-[.toast]:font-display group-[.toast]:text-xs group-[.toast]:tracking-wide group-[.toast]:rounded-lg group-[.toast]:px-3 group-[.toast]:py-1.5 group-[.toast]:font-semibold",
          cancelButton:
            "group-[.toast]:bg-gray-100 group-[.toast]:text-gray-600 group-[.toast]:rounded-lg group-[.toast]:font-display group-[.toast]:text-xs",
          closeButton:
            "group-[.toast]:bg-white group-[.toast]:border-gray-200 group-[.toast]:text-gray-500 group-[.toast]:hover:bg-gray-50",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
