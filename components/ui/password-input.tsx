"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
    /** Accessible names of the eye button, in the page's language. */
    showLabel?: string;
    hideLabel?: string;
};

/** Password box with an eye button to show / hide what was typed (so typos can be spotted). Always left-to-right. */
export default function PasswordInput({ showLabel = "Show password", hideLabel = "Hide password", className = "", ...rest }: Props) {
    const [shown, setShown] = useState(false);
    return (
        <div className="relative" dir="ltr">
            <input {...rest} type={shown ? "text" : "password"} className={`${className} pr-11`} dir="ltr" />
            <button
                type="button"
                onClick={() => setShown((v) => !v)}
                aria-label={shown ? hideLabel : showLabel}
                aria-pressed={shown}
                title={shown ? hideLabel : showLabel}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
            >
                {shown ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            </button>
        </div>
    );
}
