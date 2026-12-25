const q = (text, type, options = '') => ({ text, type, options, required: true, skipIf: '', skipTo: '' });
export const TEMPLATES = {
  'Customer satisfaction': [q('How satisfied are you?', 'rating'), q('How likely are you to recommend us?', 'nps'), q('What should we improve?', 'long')],
  'Event feedback': [q('How would you rate the event?', 'rating'), q('Would you attend again?', 'single', 'Yes, No, Not sure'), q('Any comments?', 'long')],
  'Employee pulse': [q('How was your week?', 'rating'), q('What is blocking you?', 'long')]
};
