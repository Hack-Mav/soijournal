<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths, isSameMonth, isSameDay, isToday } from 'date-fns';

	export let selectedDate: Date = new Date();
	export let visibleMonth: Date = new Date();

	const dispatch = createEventDispatcher();

	function getDaysInMonth(): Date[] {
		const start = startOfMonth(visibleMonth);
		const end = endOfMonth(visibleMonth);
		return eachDayOfInterval({ start, end });
	}

	function getEmptyDaysBefore(): number[] {
		const firstDayOfMonth = startOfMonth(visibleMonth);
		const dayOfWeek = getDay(firstDayOfMonth);
		return Array.from({ length: dayOfWeek }, (_, i) => i);
	}

	function previousMonth() {
		visibleMonth = subMonths(visibleMonth, 1);
	}

	function nextMonth() {
		visibleMonth = addMonths(visibleMonth, 1);
	}

	function selectDate(date: Date) {
		selectedDate = date;
		dispatch('dateSelected', { date });
	}

	function goToToday() {
		const today = new Date();
		visibleMonth = today;
		selectedDate = today;
		dispatch('dateSelected', { date: today });
	}

	// Optimize DatePicker reactive statements to run only when month changes
	$: daysInMonth = getDaysInMonth();
	$: emptyDaysBefore = getEmptyDaysBefore();
	$: monthYear = format(visibleMonth, 'MMMM yyyy');
</script>

<div class="date-picker">
	<div class="date-picker-header">
		<button class="btn-nav" on:click={previousMonth} aria-label="Previous month">
			←
		</button>
		<h2>{monthYear}</h2>
		<button class="btn-nav" on:click={nextMonth} aria-label="Next month">
			→
		</button>
	</div>

	<div class="date-picker-actions">
		<button class="btn-today" on:click={goToToday}>
			Today
		</button>
	</div>

	<div class="calendar-grid">
		<div class="calendar-weekdays">
			<div class="weekday">Sun</div>
			<div class="weekday">Mon</div>
			<div class="weekday">Tue</div>
			<div class="weekday">Wed</div>
			<div class="weekday">Thu</div>
			<div class="weekday">Fri</div>
			<div class="weekday">Sat</div>
		</div>

		<div class="calendar-days">
			{#each emptyDaysBefore as _}
				<div class="calendar-day empty"></div>
			{/each}

			{#each daysInMonth as day (day.toISOString())}
				<button
					class="calendar-day"
					class:selected={isSameDay(day, selectedDate)}
					class:today={isToday(day)}
					class:other-month={!isSameMonth(day, visibleMonth)}
					on:click={() => selectDate(day)}
					aria-label={format(day, 'EEEE, MMMM d, yyyy')}
					aria-pressed={isSameDay(day, selectedDate)}
				>
					{format(day, 'd')}
				</button>
			{/each}
		</div>
	</div>
</div>

<style>
	.date-picker {
		background: white;
		border: 1px solid #e5e7eb;
		border-radius: 0.75rem;
		padding: 1rem;
		box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
		max-width: 320px;
	}

	.date-picker-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.date-picker-header h2 {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		color: #111827;
	}

	.btn-nav {
		width: 2.5rem;
		height: 2.5rem;
		border: 1px solid #e5e7eb;
		background: white;
		border-radius: 0.5rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 1rem;
		color: #6b7280;
		transition: all 0.2s;
	}

	.btn-nav:hover {
		background-color: #f9fafb;
		color: #374151;
		border-color: #d1d5db;
	}

	.date-picker-actions {
		margin-bottom: 1rem;
		text-align: center;
	}

	.btn-today {
		padding: 0.5rem 1rem;
		border: 1px solid #e5e7eb;
		background: white;
		border-radius: 0.5rem;
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		color: #374151;
		transition: all 0.2s;
	}

	.btn-today:hover {
		background-color: #f9fafb;
		border-color: #d1d5db;
	}

	.calendar-grid {
		width: 100%;
	}

	.calendar-weekdays {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.25rem;
		margin-bottom: 0.5rem;
	}

	.weekday {
		text-align: center;
		font-size: 0.75rem;
		font-weight: 600;
		color: #6b7280;
		padding: 0.5rem 0;
	}

	.calendar-days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.25rem;
	}

	.calendar-day {
		aspect-ratio: 1;
		border: 1px solid transparent;
		background: transparent;
		border-radius: 0.5rem;
		cursor: pointer;
		font-size: 0.875rem;
		color: #374151;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.2s;
		position: relative;
	}

	.calendar-day:hover:not(.empty) {
		background-color: #f3f4f6;
		border-color: #e5e7eb;
	}

	.calendar-day.empty {
		cursor: default;
	}

	.calendar-day.other-month {
		color: #9ca3af;
	}

	.calendar-day.today {
		font-weight: 600;
		color: #3b82f6;
	}

	.calendar-day.selected {
		background-color: #3b82f6;
		color: white;
		border-color: #3b82f6;
		font-weight: 600;
	}

	.calendar-day.today.selected {
		background-color: #2563eb;
		border-color: #2563eb;
	}

	.calendar-day:focus {
		outline: none;
		box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.3);
	}

	@media (max-width: 640px) {
		.date-picker {
			max-width: 100%;
		}

		.calendar-day {
			font-size: 0.75rem;
		}

		.weekday {
			font-size: 0.625rem;
		}
	}
</style>
