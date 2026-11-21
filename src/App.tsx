import Card from './components/Card';
import PasswordGate from './components/PasswordGate';
import Snow from './components/Snow';

function Splash() {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-6">
      <Snow />
      <div className="relative z-10 text-center text-paper">
        <h1 className="text-5xl font-medium tracking-wide sm:text-7xl">Coming Soon</h1>
        <p className="mt-4 text-sm tracking-[0.4em] text-gold">OSWALD/MASSON 2026</p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <PasswordGate splash={<Splash />}>
      {card => (
        <main className="relative flex min-h-screen items-center justify-center px-4 py-6">
          <Snow />
          <div className="relative z-10 w-full max-w-lg">
            <Card card={card} />
          </div>
        </main>
      )}
    </PasswordGate>
  );
}
