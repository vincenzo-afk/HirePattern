import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-md space-y-4 py-10 text-center">
      <p className="font-mono text-5xl font-semibold text-iris">404</p>
      <p className="text-lg">Page not found.</p>
      <p className="text-sm text-paper-dim">That company or page isn&apos;t in our patterns yet.</p>
      <Link className="btn" href="/">Browse companies</Link>
    </div>
  );
}
