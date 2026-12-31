import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App.jsx';

vi.mock('../src/services/apiServices.js', async () => {
  const actual = await vi.importActual('../src/services/apiServices.js');
  return {
    ...actual,
    tripService: {
      ...actual.tripService,
      getPopularRoutes: vi.fn().mockResolvedValue([]),
      listStations: vi.fn().mockResolvedValue([
        { id: '1', name: 'Meskel Square Central Terminal', city: 'Addis Ababa', code: 'ADD-MSQ' },
        { id: '2', name: 'Adama Bus Terminal', city: 'Adama', code: 'ADA-MAIN' }
      ])
    },
    passService: {
      ...actual.passService,
      listPlans: vi.fn().mockResolvedValue([])
    }
  };
});

describe('BusGo Cloud Frontend Shell', () => {
  test('renders BusGo Cloud brand header, hero headline, booking search, and navigation', async () => {
    render(<App />);
    expect(screen.getAllByText(/BusGo Cloud/i).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: /Your Journey Starts Here\./i })
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /From \(Departure\)/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /To \(Destination\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Search Buses/i })).toBeInTheDocument();
  });
});
