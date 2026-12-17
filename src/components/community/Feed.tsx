import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchFeed, PAGE_SIZE, type FeedPost, type FeedSort } from "@/lib/community";
import { useAuth } from "@/lib/auth";
import { PostCard, PostSkeleton, useCT } from "./parts";

/** Paginated feed with infinite scroll. Bump `reloadKey` to refetch from the top. */
export function Feed({
  sort,
  search,
  author,
  reloadKey,
}: {
  sort: FeedSort;
  search?: string;
  author?: string;
  reloadKey: number;
}) {
  const t = useCT();
  const { user } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const reqId = useRef(0);
  const busy = useRef(false);

  const load = useCallback(
    async (offset: number) => {
      const id = ++reqId.current;
      busy.current = true;
      setLoading(true);
      setError(false);
      try {
        const page = await fetchFeed({ sort, offset, search, author });
        if (id !== reqId.current) return;
        setPosts((prev) => {
          const base = offset === 0 ? [] : prev;
          const seen = new Set(base.map((p) => p.id));
          return [...base, ...page.filter((p) => !seen.has(p.id))];
        });
        setDone(page.length < PAGE_SIZE);
      } catch {
        if (id === reqId.current) setError(true);
      } finally {
        if (id === reqId.current) {
          setLoading(false);
          busy.current = false;
        }
      }
    },
    [sort, search, author],
  );

  useEffect(() => {
    setPosts([]);
    setDone(false);
    void load(0);
  }, [load, reloadKey, user?.id]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !busy.current && !done && !error) void load(posts.length);
      },
      { rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [load, posts.length, done, error]);

  // Scroll to a shared post (#post-<id>) once it's loaded.
  useEffect(() => {
    const h = window.location.hash;
    if (h.startsWith("#post-")) document.querySelector(h)?.scrollIntoView({ behavior: "smooth" });
  }, [posts.length]);

  return (
    <div className="space-y-4">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} onDeleted={(id) => setPosts((l) => l.filter((x) => x.id !== id))} />
      ))}
      {loading && posts.length === 0 && (
        <>
          <PostSkeleton />
          <PostSkeleton />
        </>
      )}
      {loading && posts.length > 0 && <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />}
      {error && (
        <div className="glass rounded-2xl p-6 text-center text-sm">
          <p className="text-destructive">{t.loadFail}</p>
          <button type="button" onClick={() => void load(posts.length)} className="mt-3 rounded-xl border border-border/60 px-4 py-2 text-xs font-semibold hover:bg-accent">
            {t.retry}
          </button>
        </div>
      )}
      {!loading && !error && posts.length === 0 && (
        <p className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
          {search ? t.noResults : t.empty}
        </p>
      )}
      <div ref={sentinel} className="h-1" />
    </div>
  );
}
