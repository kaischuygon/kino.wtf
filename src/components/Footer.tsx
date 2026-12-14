import { Link } from '@tanstack/react-router';
import { FaCoffee, FaGithub } from 'react-icons/fa';

export default function Footer() {
  return (
    <footer className="p-2 text-xs border rounded-box border-base-300 bg-base-200">
      {import.meta.env.VITE_APP_ENV === 'staging' ? (
        <div className="flex justify-center mb-1">
          <span className="badge badge-warning badge-sm">
            Staging: test data, not the live site
          </span>
        </div>
      ) : null}
      <div className="flex justify-center">
        &copy; 2026&nbsp;
        <a
          href="https://www.zephy.dev"
          className="link hover:text-primary"
          rel="noopener noreferrer"
          target="_blank"
        >
          Kai Schuyler Gonzalez
        </a>
      </div>
      <div className="flex gap-2 justify-center">
        <div>
          <FaGithub className="inline" />
          &nbsp;
          <a
            href="https://github.com/kaischuygon/kino.wtf"
            className="link hover:text-primary"
            rel="noopener noreferrer"
            target="_blank"
          >
            source
          </a>
        </div>
        &bull;
        <div>
          <FaCoffee className="inline" />
          &nbsp;
          <a
            href="https://www.buymeacoffee.com/kaischuyler"
            className="link hover:text-primary"
            rel="noopener noreferrer"
            target="_blank"
          >
            Buy me a coffee?
          </a>
        </div>
        &bull;
        <div>
          <a
            href="https://github.com/kaischuygon/kino.wtf/issues"
            className="link hover:text-primary"
            rel="noopener noreferrer"
            target="_blank"
          >
            Issues?
          </a>
        </div>
        &bull;
        <div>
          <Link to="/privacy" className="link hover:text-primary">
            Privacy
          </Link>
        </div>
        &bull;
        <div>
          <Link to="/terms" className="link hover:text-primary">
            Terms
          </Link>
        </div>
      </div>
    </footer>
  );
}
