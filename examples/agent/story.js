import { script, turn } from './scripted.js';

export const OPENING = 'My train was cancelled. Can I still make dinner at Mum’s?';

export const story = script()
	.on(OPENING, (a) =>
		a
			.think('Dinner is the fixed point, so I need its time first. Then I can look for anything that arrives before it, and check what the cancelled ticket is worth.')
			.tool('calendar', { find: 'dinner' }, 900, 'Dinner at Mum’s, 7:00 PM')
			.tool('departures', { to: 'Millbrook', before: '19:00' }, 1400, '4:42 PM coach, arrives 6:31 PM')
			.tool('tickets', { ref: 'cancelled' }, 700, 'Full refund, $24.00')
			.say('Yes, with half an hour to spare.\n\nA coach leaves Central at 4:42 and reaches Millbrook at 6:31. It’s a 12 minute walk to Mum’s from the stop.\n\nThe seat is $19.50. Your cancelled train is refundable, so you’d end up $4.50 ahead.')
			.ask(
				{
					name: 'approval',
					prompt: 'Buy the 4:42 coach?',
					description: '1 seat, $19.50, card ending 0148',
					choices: [{ value: 'approve', label: 'Buy ticket' }, { value: 'deny', label: 'Not now' }]
				},
				{
					approve: turn()
						.tool('buy ticket', { coach: '16:42' }, 1500, 'Seat 14A booked')
						.tool('message', { to: 'Mum' }, 800, 'Draft saved, not sent')
						.say('Booked. You’re in seat 14A, and I’ve asked for the train refund.\n\nLeave by 4:15 to walk to Central. I drafted a note to Mum, and it’s yours to send.'),
					deny: turn().say('I haven’t bought anything. The coach had 6 seats left when I looked, so it’s worth deciding before 4:00.')
				}
			)
	)
	.otherwise((a) => a.say('This demo plays one scripted conversation, so I can’t answer that. Start again to see it.'));
