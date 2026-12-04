import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveAlertContent } from './LiveAlertContent';

describe('LiveAlertContent', () => {
  it('renders volume alert with percentage and muted label', () => {
    const { rerender } = render(
      <LiveAlertContent
        alert={{
          id: '1',
          kind: 'volume',
          title: 'Volume',
          subtitle: 'Speakers (Realtek Audio)',
          valuePercent: 72,
          isMuted: false,
          createdAt: 0,
        }}
        theme="dark"
        accentColor="#38BDF8"
        reducedMotion={false}
      />
    );

    expect(screen.getByText('Speakers (Realtek Audio)')).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();

    rerender(
      <LiveAlertContent
        alert={{
          id: '2',
          kind: 'volume',
          title: 'Audio Muted',
          valuePercent: 0,
          isMuted: true,
          createdAt: 0,
        }}
        theme="light"
        accentColor="#38BDF8"
        reducedMotion={true}
      />
    );

    expect(screen.getByText('Mute')).toBeInTheDocument();
  });

  it('renders semantic status pills for power and wifi alerts', () => {
    const { rerender } = render(
      <LiveAlertContent
        alert={{
          id: '3',
          kind: 'power',
          title: 'Charger Connected',
          subtitle: '88%',
          isPositive: true,
          createdAt: 0,
        }}
        theme="dark"
        accentColor="#38BDF8"
        reducedMotion={false}
      />
    );

    expect(screen.getByText('Charger Connected')).toBeInTheDocument();
    expect(screen.getByText('AC Power')).toBeInTheDocument();

    rerender(
      <LiveAlertContent
        alert={{
          id: '4',
          kind: 'wifi',
          title: 'Wi-Fi Enabled',
          subtitle: 'Connecting to network',
          isPositive: true,
          createdAt: 0,
        }}
        theme="dark"
        accentColor="#38BDF8"
        reducedMotion={false}
      />
    );

    expect(screen.getByText('Wi-Fi Enabled')).toBeInTheDocument();
    expect(screen.getByText('On')).toBeInTheDocument();
  });
});
