"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth/AuthProvider";

// Mirrors RegisterRequest in the OpenAPI contract. The server stays authoritative.
const PASSWORD_MIN = 12;
const PASSWORD_MAX = 128;
const NAME_MAX = 200;

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password.length < PASSWORD_MIN) {
      setPasswordError(`Use at least ${PASSWORD_MIN} characters.`);
      return;
    }
    setPasswordError(undefined);
    setSubmitting(true);
    try {
      await register({ name: name.trim(), email, password });
      router.push("/login?registered=1");
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  return (
    <Card className="auth-card">
      <h1>Create your account</h1>
      <form onSubmit={onSubmit} className="stack">
        {error ? <ErrorAlert error={error} /> : null}
        <Input
          label="Name"
          name="name"
          autoComplete="name"
          required
          maxLength={NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          required
          maxLength={PASSWORD_MAX}
          hint={`At least ${PASSWORD_MIN} characters.`}
          error={passwordError}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" loading={submitting}>
          Register
        </Button>
      </form>
      <p className="muted">
        Already registered? <Link href="/login">Log in</Link>
      </p>
    </Card>
  );
}
