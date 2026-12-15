var Debugger=Function.extend(Object, function () {
	var _=this(Debugger);
	Debugger=_[Debugger];

	function Debugger() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_entries=[];
		$this.m_listeners=new Set();
		$this.m_hasUncaught=false;
		for (let level of ['log', 'info', 'warn', 'error', 'debug']) {
			let original=console[level];
			console[level]=(...args) => {
				this.Record(level, args);
				return original.apply(console, args);
			};
		}
	}

	_['public'].Install=function (target=globalThis) {
		target.addEventListener('error', (event) => {
			this.Uncaught(target===globalThis?'Uncaught error:':'ExecuteScript uncaught error:', event.error??event.message);
		});
		target.addEventListener('unhandledrejection', (event) => {
			this.Uncaught(target===globalThis?'Unhandled rejection:':'ExecuteScript unhandled rejection:', event.reason);
		});
	};

	_['public'].Uncaught=function (message, error) {
		_(this).m_hasUncaught=true;
		this.Record('error', [message, error], true);
	};

	_['public'].Record=function (level, args, uncaught) {
		let $this=_(this);
		($this.m_entries).push(`[${new Date().toLocaleTimeString()}] ${level.toUpperCase()} ${args.map((value) => this.Format(value)).join(' ')}`);
		for (let listener of $this.m_listeners) {
			try {
				listener(true===uncaught);
			}
			catch (error) {
				($this.m_entries).push(`[${new Date().toLocaleTimeString()}] ERROR ${this.Format(error)}`);
			}
		}
	};

	_['public'].Format=function (value) {
		try {
			if (undefined!==value?.stack) {
				return value.stack;
			}
			return JSON.stringify(value)??String(value);
		}
		catch (error) {
			return '[Unable to format debug value]';
		}
	};

	_['public'].GetEntries=function () {
		return _(this).m_entries;
	};

	_['public'].HasUncaught=function () {
		return _(this).m_hasUncaught;
	};

	_['public'].Subscribe=function (listener) {
		(_(this).m_listeners).add(listener);
		return () => (_(this).m_listeners).delete(listener);
	};

	_['protected'].m_entries=null;
	_['protected'].m_listeners=null;
	_['protected'].m_hasUncaught=false;
});
