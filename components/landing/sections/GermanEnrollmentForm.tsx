"use client";

import { useState } from "react";
import { whatsappSupport } from "@/lib/whatsapp";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";

const LEVELS = [
  { value: "A1", label: "Beginner" },
  { value: "A2", label: "Elementary" },
  { value: "B1", label: "Intermediate" },
  { value: "Not sure yet", label: "Help me choose" },
];

const field =
  "mt-2 w-full rounded-[6px] border border-[#3F3F46] bg-[#1F1F1F] px-3.5 text-[15px] text-white placeholder:text-[#71717A] transition-colors focus:border-white focus:outline-none";

export default function GermanEnrollmentForm() {
  const [name, setName] = useState("");
  const [level, setLevel] = useState(LEVELS[0].value);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter your name to continue.");
      return;
    }
    const text = [
      `Hi Idress, my name is ${name.trim()}.`,
      `I'm interested in the German course. Level: ${level}.`,
      note.trim() && `Details: ${note.trim()}`,
    ]
      .filter(Boolean)
      .join("\n");
    window.open(`https://wa.me/${whatsappSupport.phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <label htmlFor="gc-name" className="text-[13px] font-medium text-[#D8D7D3]">
          Name
        </label>
        <input
          id="gc-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "gc-name-error" : undefined}
          placeholder="Full name"
          className={`${field} h-12`}
        />
        {error && (
          <p id="gc-name-error" role="alert" className="mt-2 text-[13px] font-medium text-[#FCA5A5]">
            {error}
          </p>
        )}
      </div>

      <fieldset>
        <legend className="text-[13px] font-medium text-[#D8D7D3]">Choose your German level</legend>
        <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {LEVELS.map((l) => (
            <label key={l.value} className="cursor-pointer">
              <input
                type="radio"
                name="gc-level"
                value={l.value}
                checked={level === l.value}
                onChange={() => setLevel(l.value)}
                className="peer sr-only"
              />
              <span className="flex h-full min-h-[68px] flex-col justify-center rounded-[6px] border border-[#3F3F46] px-3 py-2.5 transition-colors hover:border-[#71717A] peer-checked:border-white peer-checked:bg-white peer-checked:text-[#151515] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">
                <span className="text-[17px] font-semibold leading-tight">{l.value === "Not sure yet" ? "Not sure" : l.value}</span>
                <span className="mt-0.5 text-[12px] opacity-70">{l.value === "Not sure yet" ? "yet" : l.label}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="gc-note" className="text-[13px] font-medium text-[#D8D7D3]">
          Additional information <span className="text-[#71717A]">(optional)</span>
        </label>
        <textarea
          id="gc-note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Your current level, availability or questions"
          className={`${field} py-3`}
        />
      </div>

      <button
        type="submit"
        className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-[6px] bg-[#25D366] px-6 text-[15px] font-semibold text-[#0B1F12] transition-colors hover:bg-[#2EE073] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
      >
        <WhatsAppBrandIcon size={18} variant="white" className="[&_path]:fill-[#0B1F12]" />
        Continue on WhatsApp
      </button>
    </form>
  );
}
