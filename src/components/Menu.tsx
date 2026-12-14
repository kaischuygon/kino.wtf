import { MenuItem } from '@headlessui/react';
import { FaBars } from 'react-icons/fa';
import routes from '../routes';
import { Link, useRouterState } from '@tanstack/react-router';
import { formatCamelCase } from '../helpers/gameHelpers';
import RouteEmoji from './RouteEmoji';
import DropdownMenu, { menuItemClassName } from './DropdownMenu';

export default function Menu() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <DropdownMenu
      label="Game modes menu"
      button={<FaBars aria-hidden />}
      buttonClassName="btn btn-ghost btn-square"
      itemsClassName="w-max"
    >
      {routes.map((route) => {
        const isCurrent = pathname === route.link;
        return (
          <MenuItem key={route.link}>
            <Link
              to={route.link}
              aria-current={isCurrent ? 'page' : undefined}
              className={[
                menuItemClassName,
                'btn-md',
                isCurrent ? 'btn-primary data-focus:bg-primary/80' : '',
              ].join('\x20')}
            >
              <RouteEmoji route={route} />
              &nbsp;{formatCamelCase(route.title)}
            </Link>
          </MenuItem>
        );
      })}
    </DropdownMenu>
  );
}
