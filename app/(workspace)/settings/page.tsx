"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Clock3, Monitor, RotateCcw, SlidersHorizontal, UserRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { safeNext } from "@/lib/auth/validation";
import "@/app/auth.css";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { useNextwise } from "@/components/app-provider";
import { validatePreferences } from "@/lib/settings-validation";
import type { UserPreferences } from "@/types/nextwise";

const SECTIONS = [
  { id: "focus-preferences", label: "Focus", icon: SlidersHorizontal },
  { id: "schedule", label: "Work hours", icon: Clock3 },
  { id: "display", label: "Appearance", icon: Monitor },
  { id: "profile", label: "Workspace", icon: UserRound },
];
const FOCUS_TIMES = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hr" },
  { value: 120, label: "2 hr" },
];
const ENERGY_LEVELS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;
const THEMES = [
  { value: "system", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
const ACCENTS = ["blue", "jade", "violet", "rose", "amber"] as const satisfies readonly UserPreferences["accent"][];
const TIME_ZONES = ["Asia/Manila", "America/Los_Angeles", "America/New_York", "Europe/London", "Europe/Paris", "Asia/Tokyo", "Australia/Sydney", "UTC"];
const VALIDATED_FIELDS = ["workStart", "workEnd", "timezone", "name"] as const;
const WORK_HOUR_FIELDS = [
  { key: "workStart", id: "settings-start", label: "Start time" },
  { key: "workEnd", id: "settings-end", label: "End time" },
] as const;

export default function SettingsPage() {
  const params = useSearchParams();
  const account = params.get("account");
  const { state, hydrated, isGuest, canSignIn, setPreferences, resetDemo, storageWarning } = useNextwise();
  const [draft, setDraft] = useState<Partial<UserPreferences>>({});
  const [saved, setSaved] = useState(false);
  const [attemptedSave, setAttemptedSave] = useState(false);
  const values = { ...state.preferences, ...draft };
  const errors = attemptedSave ? validatePreferences(values) : {};
  const dirty = Object.keys(draft).length > 0;
  const savedFocusTime = state.preferences.availableMinutes;
  const focusTimes = FOCUS_TIMES.some(({ value }) => value === savedFocusTime)
    ? FOCUS_TIMES
    : [...FOCUS_TIMES, { value: savedFocusTime, label: `${savedFocusTime} min` }];

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 3000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty) return;

    const validation = validatePreferences(values);
    const invalid = VALIDATED_FIELDS.find((field) => validation[field]);
    if (invalid) {
      setAttemptedSave(true);
      const control = event.currentTarget.elements.namedItem(invalid);
      if (control instanceof HTMLInputElement) control.focus();
      return;
    }

    setPreferences(draft.name === undefined ? draft : { ...draft, name: draft.name.trim() });
    setDraft({});
    setAttemptedSave(false);
    setSaved(true);
  }

  function update<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) {
    setDraft((current) => {
      const next = { ...current };
      if (value === state.preferences[key]) delete next[key];
      else next[key] = value;
      return next;
    });
    setSaved(false);
  }

  if (!hydrated) return <div className="loading-line">Loading settings…</div>;

  return <div className="settings-screen">
    <div className="page-heading"><h1>Settings</h1></div>
    <section className="settings-account" aria-label="Account">
      <div className="account-row">
        {isGuest ? <>
          <div><strong>You’re not signed in</strong>
            <p>Guest tasks stay in this browser, separate from your account.</p>
          </div>
          <Link className="button" href={account ? "/settings" : "/settings?account=login"} replace>
            {account ? "Close" : "Sign in"}
          </Link>
        </> : <><strong>Signed in</strong><div className="settings-signout"><SignOutButton /></div></>}
      </div>
      {isGuest && (account === "login" || account === "signup") && (
        <div className="auth-form-panel">
          <AuthForm key={account} mode={account} configured={canSignIn} next={safeNext(params.get("next"))}
            initialError={params.get("error") === "link" ? "This link is invalid or has expired. Request a new link and try again." : ""} />
        </div>
      )}
    </section>
    <form className="settings-layout" onSubmit={submit} noValidate>
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`}><Icon size={16} aria-hidden="true" />{label}</a>)}
      </nav>
      <div className="settings-content">
        <section className="settings-section surface" id="focus-preferences" aria-labelledby="settings-focus-title" tabIndex={-1}>
          <div className="settings-section-head">
            <h2 id="settings-focus-title">Focus preferences</h2>
            <p>Set how much time you can focus and how much energy you have.</p>
          </div>
          <fieldset className="settings-options">
            <legend>Available focus time</legend>
            <div className="settings-choices settings-time-choices">
              {focusTimes.map(({ value, label }) => <label className="settings-choice" key={value}>
                <input className="sr-only" type="radio" name="availableMinutes" value={value} checked={values.availableMinutes === value} onChange={() => update("availableMinutes", value)} />
                <span>{label}</span>
              </label>)}
            </div>
          </fieldset>
          <fieldset className="settings-options">
            <legend>Energy</legend>
            <div className="settings-choices">
              {ENERGY_LEVELS.map(({ value, label }) => <label className="settings-choice" key={value}>
                <input className="sr-only" type="radio" name="energy" value={value} checked={values.energy === value} onChange={() => update("energy", value)} />
                <span>{label}</span>
              </label>)}
            </div>
          </fieldset>
        </section>

        <section className="settings-section surface" id="schedule" aria-labelledby="settings-hours-title" tabIndex={-1}>
          <div className="settings-section-head">
            <h2 id="settings-hours-title">Work hours</h2>
            <p>Focus blocks are scheduled within these hours in your time zone.</p>
          </div>
          <div className="settings-two-col">
            {WORK_HOUR_FIELDS.map(({ key, id, label }) => <div className="settings-field" key={key}>
              <label htmlFor={id}>{label}</label>
              <input id={id} name={key} type="time" className="field" value={values[key]} onChange={(event) => update(key, event.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${id}-error` : undefined} />
              {errors[key] && <small className="field-error" id={`${id}-error`}>{errors[key]}</small>}
            </div>)}
          </div>
          <div className="settings-field">
            <label htmlFor="settings-timezone">Time zone</label>
            <input id="settings-timezone" name="timezone" className="field" list="settings-timezones" value={values.timezone} onChange={(event) => update("timezone", event.target.value)} aria-invalid={Boolean(errors.timezone)} aria-describedby={errors.timezone ? "settings-timezone-error settings-timezone-hint" : "settings-timezone-hint"} />
            <datalist id="settings-timezones">{TIME_ZONES.map((timezone) => <option key={timezone} value={timezone} />)}</datalist>
            {errors.timezone && <small className="field-error" id="settings-timezone-error">{errors.timezone}</small>}
            <small id="settings-timezone-hint">Use an IANA time zone, such as Asia/Manila.</small>
          </div>
        </section>

        <section className="settings-section surface" id="display" aria-labelledby="settings-appearance-title" tabIndex={-1}>
          <div className="settings-section-head"><h2 id="settings-appearance-title">Appearance</h2>
            <p>Mode and color changes apply immediately.</p>
          </div>
          <fieldset className="settings-options">
            <legend>Mode</legend>
            <div className="settings-choices settings-theme-choices">
              {THEMES.map(({ value, label }) => <label className="settings-choice" key={value}>
                <input className="sr-only" type="radio" name="theme" value={value} checked={values.theme === value} onChange={() => setPreferences({ theme: value })} />
                <span><i className="settings-theme-preview" data-mode={value} aria-hidden="true" />{label}</span>
              </label>)}
            </div>
          </fieldset>
          {(["accent", "focusColor"] as const).map((key) => (
            <fieldset className="settings-options" key={key}>
              <legend>{key === "accent" ? "Accent color" : "Focus color"}</legend>
              <div className="settings-choices settings-accents">
                {key === "focusColor" && <label className="accent-choice" data-accent="energy">
                  <input className="sr-only" type="radio" name={key} value="energy"
                    checked={(values.focusColor ?? "energy") === "energy"} onChange={() => setPreferences({ focusColor: "energy" })} />
                  <span><i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>Match energy</span>
                </label>}
                {ACCENTS.map((accent) => <label className="accent-choice" key={accent} data-accent={accent}>
                  <input className="sr-only" type="radio" name={key} value={accent}
                    checked={(values[key] ?? (key === "accent" ? "blue" : "energy")) === accent}
                    onChange={() => setPreferences({ [key]: accent })} />
                  <span><i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>{accent}</span>
                </label>)}
              </div>
            </fieldset>
          ))}
          <label className="settings-checkbox">
            <span><b>Show context on Today</b><small>Include schedule and deadline details.</small></span>
            <input type="checkbox" checked={values.contextPanelOpen} onChange={(event) => update("contextPanelOpen", event.target.checked)} />
          </label>
        </section>

        <section className="settings-section surface" id="profile" aria-labelledby="settings-workspace-title" tabIndex={-1}>
          <div className="settings-section-head"><h2 id="settings-workspace-title">Workspace</h2></div>
          <div className="settings-field">
            <label htmlFor="settings-name">Name</label>
            <input id="settings-name" name="name" className="field" value={values.name} onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "settings-name-error" : undefined} />
            {errors.name && <small className="field-error" id="settings-name-error">{errors.name}</small>}
          </div>
          <div className="settings-data" id="data">
            <h3>Browser storage</h3>
            <p>{storageWarning ? "Changes are available for this session only." : "Tasks and preferences are saved in this browser."}</p>
            <div className="settings-data-actions">
              <button type="button" className="button" onClick={() => {
                if (!resetDemo()) return;
                setDraft({});
                setAttemptedSave(false);
                setSaved(false);
              }}><RotateCcw size={14} aria-hidden="true" />Reset demo data</button>
            </div>
          </div>
        </section>
        <div className="settings-save-row" data-sticky={dirty || saved}>
          <span role="status">
            {Object.keys(errors).length ? "Check the highlighted fields." : dirty ? "Unsaved changes" : storageWarning ? "Changes are available for this session only." : saved ? <><Check size={15} aria-hidden="true" />Preferences saved</> : "All changes saved"}
          </span>
          <button className="button button-primary" type="submit" disabled={!dirty}>Save changes</button>
        </div>
      </div>
    </form>
  </div>;
}
