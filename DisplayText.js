var DisplayText=Function.extend(Object, function () {
	var _=this(DisplayText);
	DisplayText=_[DisplayText];

	function DisplayText(locale, x) {
		if(_!==x){
			throw new Error('Cannot instantiate implementation type');
		}

		_['base'].apply(this, arguments);
		this['m_locale']=locale;
	}

	_['public'].GetLocale=function () {
		return _(this).m_locale;
	};

	_['public'].GetEntries=function () {
		return Object.assign({}, _(this).m_entries);
	};

	_['protected'].m_entries={
		tagline: 'Describe what you want to do'
		, editor: 'Editor'
		, dialogue: 'Dialogue'
		, download: 'Download'
		, empty: 'No media selected. Load an image or describe an idea in chat.'
		, media: '＋ Media'
		, generating: 'Generating image …'
		, copyPrompt: 'Copy prompt'
		, generate: 'Generate image'
		, ratio: 'Output ratio'
		, original: 'Original'
		, input: 'Write a message …'
		, send: 'Send'
		, stop: 'Stop'
		, you: 'You'
		, agent: 'Assistant'
		, promptDraft: 'Combined prompt draft: '
		, copy: 'Copy'
		, thinking: 'Thinking …'
		, waiting: 'Waiting to start …'
		, stopped: 'Stopped'
		, loading: 'Loading …'
		, reload: 'Reload'
		, debug: 'Debug'
		, error: 'Error'
		, unhandledrejection: 'Unhandled rejection'
		, renderFailure: 'Unable to display the render failure:'
		, conversationError: 'Conversation error:'
		, translationFailed: 'Translation failed:'
		, readCompiledSourceFailed: 'Unable to read compiled source:'
		, displayLoadFailure: 'Unable to display the load failure:'
		, artworkUpdateFailed: 'Artwork update failed:'
		, methodFailed: 'Method failed:'
		, subscriberFailed: 'Subscriber failed:'
		, clipboardUnavailable: 'Clipboard API unavailable:'
		, mediaSelectionFailed: 'Media selection failed:'
		, uiEventFailed: 'UI event failed:'
		, sourcePreparationFailed: 'Source preparation failed:'
	};

	_['protected'].m_locale=null;
	_['private'].m_ready=null;

	DisplayText.CreateAsync=async function (locale) {
		let instance=DisplayText.GetInstance(locale);
		if (undefined!==instance) {
			return _(instance).m_ready??instance;
		}
		instance=new DisplayText(locale, _);
		(DisplayText.Instances).push(instance);
		let ready=(async function () {
			try {
				let response=await Flow.generate.text(`
請保持以下字典的所有 key，將每個 value 翻譯為 ${locale} 語系
並只回傳可供 JSON.parse 直接解析的 JSON 物件文字
${JSON.stringify((DisplayText.Default).GetEntries())}
`);
				_(instance).m_entries=JSON.parse(response['text']);
				return instance;
			}
			catch (error) {
				(ThrowHelper.Log).call(Debugger.Default, error);
				return DisplayText.Default;
			}
		})();
		_(instance).m_ready=ready;
		return ready;
	};

	DisplayText.GetInstance=function (locale) {
		return (DisplayText.Instances).find(value => value.GetLocale()===locale);
	};

	DisplayText.GetEntriesAsync=async function (locale) {
		return (await DisplayText.CreateAsync(locale)).GetEntries();
	};

	DisplayText.GetText=function (locale, key) {
		let instance=DisplayText.GetInstance(locale);
		if (undefined===instance) {
			DisplayText.CreateAsync(locale);
			instance=DisplayText.Default;
		}
		return (_(instance).m_entries)?.[key]??(_(DisplayText.Default).m_entries)[key]??key;
	};

	DisplayText.Default=new DisplayText('en', _);
	DisplayText.Instances=[DisplayText.Default];
});
