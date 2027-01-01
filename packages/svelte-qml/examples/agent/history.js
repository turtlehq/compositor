// Day grouping and seeded demo chats for the agent app's history sidebar.
// Pure Date arithmetic — Qt's JS engine has no Intl.

const DAY_MS = 24 * 60 * 60 * 1000;

function dayStart(ms) {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function dayBucket(timestamp, now = Date.now()) {
	const diff = dayStart(now) - dayStart(timestamp ?? now);
	if (diff <= 0) return 'Today';
	if (diff <= DAY_MS) return 'Yesterday';
	return 'Earlier';
}

export function seedChats(now = Date.now()) {
	const longMessages = [];
	for (let i = 1; i <= 30; i++) {
		longMessages.push({
			id: `p2-u-${i}`,
			role: 'user',
			parts: [{ type: 'text', text: `Checkpoint ${i}: how should we structure module ${i}?` }]
		});
		longMessages.push({
			id: `p2-a-${i}`,
			role: 'assistant',
			parts: [
				{
					type: 'text',
					text: `**Module ${i}** should keep its state local and expose a small contract.\n\n- Keep rendering pure\n- Share types via \`#platform\``
				}
			]
		});
	}

	return [
		{
			id: 'past-1',
			title: 'Spring snowboard wax',
			updatedAt: now - DAY_MS,
			messages: [
				{
					id: 'p1-u1',
					role: 'user',
					parts: [{ type: 'text', text: 'What wax should I use for slushy spring snow?' }]
				},
				{
					id: 'p1-a1',
					role: 'assistant',
					parts: [
						{ type: 'reasoning', text: 'Spring corn snow is wet and warm, usually around 0 to 10 C.' },
						{ type: 'tool-call', id: 'p1-call-1', toolName: 'weather', args: { week: 'next' } },
						{ type: 'tool-result', id: 'p1-call-1', toolName: 'weather', args: { week: 'next' }, result: 'Highs 4–8°C, corn snow' },
						{
							type: 'text',
							text: 'Go with a **warm, yellow all-temp or spring wax** (0°C to 10°C) and brush a deeper structure into the base so water sheds instead of suctioning.'
						}
					]
				},
				{
					id: 'p1-u2',
					role: 'user',
					parts: [{ type: 'text', text: 'Should I iron or rub it on?' }]
				},
				{
					id: 'p1-a2',
					role: 'assistant',
					parts: [
						{
							type: 'text',
							text: 'Hot-iron once before the weekend for durability, then carry a rub-on block for the afternoon slush.'
						}
					]
				}
			]
		},
		{
			id: 'past-2',
			title: 'Long architecture review',
			updatedAt: now - 2 * DAY_MS,
			messages: longMessages
		},
		{
			id: 'past-3',
			title: 'Grocery list for Sunday',
			updatedAt: now - 3 * DAY_MS,
			messages: [
				{
					id: 'p3-u1',
					role: 'user',
					parts: [{ type: 'text', text: 'Remind me what I need for Sunday soup.' }]
				},
				{
					id: 'p3-a1',
					role: 'assistant',
					parts: [
						{
							type: 'text',
							text: '- Leeks and yellow onions\n- Yukon gold potatoes\n- Vegetable broth\n- Crusty sourdough'
						}
					]
				}
			]
		}
	];
}

