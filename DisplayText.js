var DisplayText=Function.extend(Promise, function () {
	var _=this(DisplayText);
	DisplayText=_[DisplayText];

	function DisplayText(locale) {
		if (locale instanceof Function) {
			_['base'].call(this, locale);
			return;
		}

		let resolve;
		_['base'].call(this, (done) => {
			resolve=done;
		})(function () {
			this.Locale=locale;
			this.Entries=DisplayText.Default?.Entries??this.Entries;
			resolve(locale==='en'?this.Entries:DisplayText.Translate(this));
		});
	}

	DisplayText.Translate=async function (text) {
		let entries=text.Entries;
		let keys=Object.keys(entries);
		try {
			let response=await Flow.generate.text(Object.values(entries).join('\n')
				, {systemInstruction:`${entries.translate} ${text.Locale}`});
			let values=(response.text).trim().split(/\r?\n/);
			if (values.length!==keys.length) {
				throw new Error(entries.assistantInvalidResponse);
			}
			text.Entries=Object.fromEntries(keys.map((key, index) => [key, values[index]]));
		}
		catch (error) {
			ThrowHelper.Report(error);
		}
		return text.Entries;
	};

	_['public'].Entries={
		tagline: 'Describe what you want to do'
		, editor: 'Editor'
		, dialogue: 'Dialogue'
		, download: 'Download'
		, empty: 'No media selected. Load an image or describe an idea in chat.'
		, media: '＋ Media'
		, generating: 'Generating image…'
		, copyPrompt: 'Copy prompt'
		, generate: 'Generate image'
		, ratio: 'Output ratio'
		, original: 'Original'
		, input: 'Write a message…'
		, send: 'Send'
		, stop: 'Stop'
		, you: 'You'
		, agent: 'Assistant'
		, promptDraft: 'Combined prompt draft: '
		, copy: 'Copy'
		, thinking: 'Thinking…'
		, waiting: 'Waiting to start…'
		, stopped: 'Stopped'
		, debug: 'Debug'
		, debugError: 'Error'
		, error: 'Uncaught error'
		, unhandledrejection: 'Unhandled rejection'
		, scriptError: 'Script error'
		, assistantInvalidResponse: 'The assistant returned an invalid response.'
		, translate: 'Translate each input line into the locale below. Return one line per input line in the same order, with no numbering, line breaks inside a translation, or markdown. Preserve identifiers and JSON field names exactly. Locale'
		, assistantInstruction: 'Respond in the current conversation language, or Language for startup. On startup greet the user and ask what they need. Use Message and Messages for conversation and Event and Value for notifications. Return one JSON object with Reply, MethodName and Arguments. Use a null MethodName to finish. InvalidResponse means retry with valid JSON only. Each MethodResults entry is [method name, failed, result or error message, message shortened]. Use actual results and errors to decide what to do next. Use TypeLoader.GetNames and TypeLoader.GetSourceAsync to inspect available features. Prefer existing non-generative editing methods unless asked to generate. For custom modules follow https://esm.sh/gh/kenkin360/Function.extend/README.md?raw and existing extensions. Install with TypeLoader.Install using Arguments {name,source} with the complete JavaScript source. Install an extension only if needed and not installed. Use its public static Run method after installing. Use TypeLoader.Revert to restore the previous version. Generate images with ImageService.Generate and Arguments {prompt,aspectRatio,useCurrentImage} and videos with VideoService.Generate and Arguments {prompt,aspectRatio,durationSeconds,resolution}.'
	};

	_['public'].Locale=null;

	DisplayText.GetInstance=function (locale) {
		let language=/^en(?:-|$)/i.test(locale??'en')?'en':locale;
		let instance=(DisplayText.Instances).find(value => value.Locale===language);

		if (null==instance) {
			instance=new DisplayText(language);
			DisplayText.Instances.push(instance);
		}

		return instance;
	};

	DisplayText.GetText=function (locale, key) {
		return DisplayText.GetInstance(locale).Entries?.[key]??DisplayText.Default.Entries[key]??key;
	};

	DisplayText.Default=new DisplayText('en');
	DisplayText.Instances=[DisplayText.Default];
});
