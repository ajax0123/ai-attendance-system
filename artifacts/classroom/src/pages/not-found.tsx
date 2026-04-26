import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { School } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-background p-4 text-center">
      <div className="space-y-6 max-w-md w-full flex flex-col items-center">
        <div className="p-4 bg-primary/10 rounded-full">
          <School className="w-12 h-12 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tighter text-foreground">404</h1>
          <h2 className="text-xl font-semibold tracking-tight text-muted-foreground">Page not found</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          We couldn't find the page you were looking for. It might have been moved or doesn't exist.
        </p>
        <div className="pt-4 w-full">
          <Link href="/">
            <Button size="lg" className="w-full">
              Return Home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
