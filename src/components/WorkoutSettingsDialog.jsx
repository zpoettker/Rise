import { useState } from 'react'
import { useWeightGoal } from '../hooks/useWeightGoal'
import { MAX_WEEKLY_GOAL } from '../lib/logins'
import { Button } from './ui/Button'
import { Dialog, DialogTitle } from './ui/Dialog'
import { SegmentedControl } from './ui/SegmentedControl'
import { ImportSection } from './ImportSection'
import { PhoneSyncSection } from './PhoneSyncSection'
import { WeightGoalFields } from './WeightDialogs'

const DAYS = Array.from({ length: MAX_WEEKLY_GOAL }, (_, i) => ({
  value: i + 1,
  label: String(i + 1),
}))

// The gear on the Workout tab: the weekly goal, the weight chart's unit and
// goal weight (also reachable from the chart's "Set goal"), and importing
// Strong workouts or scale weigh-ins, and connecting the iPhone for Health sync
// (those parts act right away).
export function WorkoutSettingsDialog({ state, signedIn = false, onSave, onImport, onClose }) {
  const { settings } = state
  const [weeklyGoal, setWeeklyGoal] = useState(settings.workoutWeeklyGoal)
  const weight = useWeightGoal(settings)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (weight.valid) onSave({ workoutWeeklyGoal: weeklyGoal, ...weight.result })
  }

  return (
    <Dialog onClose={onClose} medium>
      {/* Import sits inside the form so Cancel / Save come last; its own
          buttons act right away and never submit */}
      <form onSubmit={handleSubmit}>
        <div className="space-y-5 p-6">
          <DialogTitle label="Settings">Your workout goal</DialogTitle>

          <div>
            <span className="text-sm font-semibold text-ink-soft">Workout days per week</span>
            <div className="mt-1.5">
              <SegmentedControl
                label="Workout days per week"
                options={DAYS}
                value={weeklyGoal}
                onChange={setWeeklyGoal}
              />
            </div>
            <span className="mt-1.5 block text-xs text-ink-soft">
              A Mon–Sun week is on goal once you work out on {weeklyGoal}{' '}
              {weeklyGoal === 1 ? 'day' : 'different days'}. Changes apply to past weeks too.
            </span>
          </div>

          <div className="space-y-5 border-t border-line pt-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-soft">Weight</p>
            <WeightGoalFields goal={weight} />
          </div>

          <p className="text-xs text-ink-soft">
            Your name, day start, tabs and backups are in the All tab's settings.
          </p>
        </div>

        <ImportSection state={state} onImport={onImport} />
        {/* the phone sends to your account, so it needs one (not the demo) */}
        {signedIn && <PhoneSyncSection />}

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!weight.valid}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
