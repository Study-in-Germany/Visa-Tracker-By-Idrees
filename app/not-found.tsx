import Link from "next/link";
import ErrorScreen from "@/components/ui/ErrorScreen";

export default function NotFound() {
  return (
    <ErrorScreen
      title="Page not found"
      message="The page you're looking for doesn't exist or may have moved."
      actions={
        <Link href="/overview" className="btn-primary !min-h-[40px]">
          Back to overview
        </Link>
      }
    />
  );
}
