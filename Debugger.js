var Debugger=Function.extend(Object, function () {
	var _=this(Debugger);
	Debugger=_[Debugger];

	function Debugger() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_entries=[];
		$this.m_errors=[];
		$this.m_events=new EventTarget();
	}

	_['public'].GetEntries=function () {
		return _(this).m_entries;
	};

	_['public'].Read=function (index) {
		return (_(this).m_errors).at(-1-index)??null;
	};

	_['public'].Subscribe=function (listener) {
		let events=_(this).m_events;
		events.addEventListener('record', listener);
		return () => events.removeEventListener('record', listener);
	};

	_['protected'].Add=function (value, kind) {
		let $this=_(this);
		let entry=[new Date(), value, kind];
		($this.m_entries).push(entry);
		($this.m_events).dispatchEvent(new CustomEvent('record', {detail:entry}));
	};

	_['public'].RecordResponse=function (value) {
		_(this).Add(value, 'agent');
	};

	_['public'].Record=function (error) {
		(_(this).m_errors).push(error);
		_(this).Add(error, 'error');
	};

	_['public'].Log=function (error) {
		if (error instanceof Error) {
			if (true===(_(this).m_errors).includes(error)) {
				return;
			}
		}
		this.Record(error);
	};

	_['public'].RecordUncaught=function (error) {
		(_(this).m_errors).push(error);
		_(this).Add(error, 'uncaught');
	};

	_['public'].Install=function (target) {
		for (let name of ['error', 'unhandledrejection']) {
			target.addEventListener(name, (event) => {
				this.RecordUncaught(event.error??event.reason??event.message);
				event.preventDefault();
			});
		}
	};

	_['protected'].m_entries=null;
	_['protected'].m_errors=null;
	_['protected'].m_events=null;

	Debugger.Default=new Debugger();
	(Debugger.Default).Install(globalThis);
});
