import { type Person } from "../lib/model"

export function AvengersView({ person }: { person: Person }) {
  void person
  return <p className="text-sm text-muted">Avengers se připravují.</p>
}
