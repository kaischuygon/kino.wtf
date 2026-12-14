import { createFileRoute } from '@tanstack/react-router';
import RouteLinks from '../components/RouteLinks';

export const Route = createFileRoute('/')({
  component: Home,
});

function Home() {
  return (
    <section id="homepage" className="p-3 flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-display font-bold">Kino.wtf</h1>
        <p className="text-base text-base-content/80">
          Solve cinema puzzles across six modes: guess the actor, movie or director from clues, sort
          movies by release date, and take on weekly actor and movie challenges. Track your streaks
          and share your results.
        </p>
        <p className="text-sm text-base-content/70">
          New rounds drop daily for Actors, Movies &amp; Release Dates, with fresh Directors and
          challenge rounds each week.
        </p>
      </div>
      <hr className="border-base-300" />
      <RouteLinks />
      <p className="text-xs text-center text-base-content/70 mt-2">
        Sign in to sync your progress and compete with friends.
      </p>
    </section>
  );
}
