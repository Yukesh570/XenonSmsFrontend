import React, { useState, type KeyboardEvent, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Copy, Check, ChevronDown, X, Pencil } from "lucide-react";
import { toast } from "react-toastify";

interface MultiEmailInputProps {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const MultiEmailInput: React.FC<MultiEmailInputProps> = ({
  label,
  name,
  value,
  onChange,
  placeholder,
  disabled,
}) => {
  const [inputValue, setInputValue] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placement: "bottom" | "top";
  } | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const emails = value ? value.split(",").map((e) => e.trim()).filter((e) => e !== "") : [];

  const copyText = useCallback(async (text: string, key: string, successMsg: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedKey(key);
      toast.success(successMsg);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  }, []);

  const updatePosition = useCallback(() => {
    if (!boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = Math.min(280, 48 + emails.length * 40);
    const placement = spaceBelow < estimatedHeight && rect.top > spaceBelow ? "top" : "bottom";
    const width = Math.max(rect.width, 280);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

    setCoords({
      top: placement === "bottom" ? rect.bottom + 4 : rect.top - 4,
      left,
      width,
      placement,
    });
  }, [emails.length]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        boxRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDownGlobal = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDownGlobal);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDownGlobal);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (emails.length === 0 && isOpen) {
      setIsOpen(false);
    }
  }, [emails.length, isOpen]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();

      const newEmail = inputValue.trim();
      if (newEmail && !emails.includes(newEmail)) {
        const newValue = [...emails, newEmail].join(",");
        onChange(name, newValue);
        setInputValue("");
        setTimeout(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollLeft = scrollContainerRef.current.scrollWidth;
          }
        }, 10);
      }
    } else if (e.key === "Backspace" && !inputValue && emails.length > 0) {
      const newEmails = [...emails];
      newEmails.pop();
      onChange(name, newEmails.join(","));
    }
  };

  const removeEmail = (indexToRemove: number) => {
    const emailToRemove = emails[indexToRemove];
    const confirmed = window.confirm(`Remove "${emailToRemove}"?`);
    if (!confirmed) return;

    const newEmails = emails.filter((_, index) => index !== indexToRemove);
    onChange(name, newEmails.join(","));
  };

  const editEmail = (indexToEdit: number) => {
    if (disabled) return;
    const emailToEdit = emails[indexToEdit];
    const newEmails = emails.filter((_, index) => index !== indexToEdit);
    onChange(name, newEmails.join(","));
    setInputValue(emailToEdit);
    setIsOpen(false);
    setTimeout(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollLeft = scrollContainerRef.current.scrollWidth;
      }
      const input = document.getElementById(`${name}-input`) as HTMLInputElement;
      input?.focus();
    }, 10);
  };

  const handleBlur = () => {
    const newEmail = inputValue.trim();
    if (newEmail && !emails.includes(newEmail)) {
      const newValue = [...emails, newEmail].join(",");
      onChange(name, newValue);
      setInputValue("");
    }
  };

  return (
    <div className="flex flex-col w-full">
      <label
        htmlFor={`${name}-input`}
        title={label}
        className="mb-1.5 block text-xs font-medium text-text-secondary dark:text-gray-400 truncate"
      >
        {label}
      </label>
      <div
        ref={boxRef}
        onClick={() => {
          if (disabled) {
            if (emails.length > 0) setIsOpen((prev) => !prev);
            return;
          }
          const input = document.getElementById(`${name}-input`) as HTMLInputElement;
          input?.focus();
        }}
        className={`w-full h-[34px] rounded-lg border shadow-input transition duration-150 ease-in-out flex items-center overflow-hidden ${
          disabled
            ? "bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed dark:bg-gray-800 dark:border-gray-700 dark:text-gray-500"
            : "bg-white border-gray-200 text-text-primary dark:bg-gray-800 dark:border-gray-700 dark:text-white focus-within:border-primary focus-within:outline-none focus-within:ring-1 focus-within:ring-primary dark:focus-within:border-primary dark:focus-within:ring-primary cursor-text"
        }`}
      >
        <div
          ref={scrollContainerRef}
          className={`flex-1 min-w-0 flex flex-nowrap gap-1.5 items-center h-full overflow-x-auto overflow-y-hidden scrollbar-none ${
            emails.length > 0 ? "pl-3 pr-1.5" : "px-3"
          }`}
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {emails.map((email, index) => (
            <span
              key={index}
              className={`flex-shrink-0 inline-flex items-center gap-1 border px-2 py-0.5 rounded text-xs whitespace-nowrap ${
                disabled
                  ? "bg-gray-200/70 dark:bg-gray-700/70 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300"
                  : "bg-gray-100 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-800 dark:text-gray-200"
              }`}
            >
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) {
                    copyText(email, `chip-${index}`, `Copied "${email}"`);
                  } else {
                    editEmail(index);
                  }
                }}
                className={
                  disabled
                    ? "cursor-pointer hover:underline truncate max-w-[160px]"
                    : "cursor-pointer hover:underline truncate max-w-[160px]"
                }
                title={disabled ? `${email} (Click to copy)` : `${email} (Click to edit)`}
              >
                {email}
              </span>
              {!disabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeEmail(index);
                  }}
                  className="text-gray-400 hover:text-red-500 focus:outline-none ml-0.5 leading-none text-sm font-semibold"
                  title="Remove"
                >
                  &times;
                </button>
              )}
            </span>
          ))}
          {(!disabled || emails.length === 0) && (
            <input
              id={`${name}-input`}
              type="text"
              autoComplete="off"
              className="flex-1 min-w-[100px] outline-none border-none focus:ring-0 p-0 text-xs sm:text-sm bg-transparent text-text-primary dark:text-white placeholder-gray-400 dark:placeholder-gray-500 disabled:cursor-not-allowed"
              style={
                inputValue
                  ? { minWidth: `${Math.max(inputValue.length + 2, 12)}ch` }
                  : undefined
              }
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              placeholder={emails.length === 0 ? placeholder : ""}
              disabled={disabled}
            />
          )}
        </div>

        {emails.length > 0 && (
          <div
            className="flex-shrink-0 flex items-center gap-1 pr-2 pl-1 h-full border-l border-gray-200/70 dark:border-gray-700/70"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                copyText(
                  emails.join(", "),
                  "all",
                  emails.length === 1
                    ? `Copied "${emails[0]}"`
                    : `Copied ${emails.length} items to clipboard`
                )
              }
              className="p-1 rounded text-gray-400 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors"
              title={emails.length === 1 ? "Copy" : "Copy all"}
            >
              {copiedKey === "all" ? (
                <Check size={13} className="text-green-500" />
              ) : (
                <Copy size={13} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[11px] font-medium text-gray-500 dark:text-gray-400 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors"
              title={`View all (${emails.length})`}
            >
              {emails.length > 1 && <span>{emails.length}</span>}
              <ChevronDown
                size={13}
                className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        )}
      </div>

      {isOpen &&
        coords &&
        emails.length > 0 &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.placement === "bottom" ? coords.top : undefined,
              bottom:
                coords.placement === "top"
                  ? window.innerHeight - coords.top
                  : undefined,
              left: coords.left,
              width: coords.width,
            }}
            className="z-[99999] rounded-lg bg-white dark:bg-gray-800 shadow-lg ring-1 ring-black ring-opacity-5 border border-gray-200 dark:border-gray-700 overflow-hidden"
          >
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80">
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {label} ({emails.length})
              </span>
              {emails.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      emails.join(", "),
                      "popover-all",
                      `Copied ${emails.length} items to clipboard`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  {copiedKey === "popover-all" ? (
                    <>
                      <Check size={12} className="text-green-500" />
                      <span className="text-green-500">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy all</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <div className="max-h-56 overflow-y-auto custom-grid-scroll divide-y divide-gray-100 dark:divide-gray-700/60">
              {emails.map((email, index) => (
                <div
                  key={`${email}-${index}`}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                >
                  <span className="text-xs text-text-primary dark:text-gray-200 break-all select-all">
                    {email}
                  </span>
                  <div className="flex-shrink-0 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyText(email, `row-${index}`, `Copied "${email}"`)}
                      className="p-1 rounded text-gray-400 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      title="Copy"
                    >
                      {copiedKey === `row-${index}` ? (
                        <Check size={13} className="text-green-500" />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                    {!disabled && (
                      <>
                        <button
                          type="button"
                          onClick={() => editEmail(index)}
                          className="p-1 rounded text-gray-400 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                          title="Edit"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEmail(index)}
                          className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                          title="Remove"
                        >
                          <X size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default MultiEmailInput;
