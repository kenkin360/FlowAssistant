var Diagnostics=Function.extend(React.Component, function () {
	var _=this(Diagnostics);
	Diagnostics=_[Diagnostics];

	function Diagnostics(props) {
		_['base'].apply(this, arguments);
		_(this).m_unsubscribe=null;
		_(this).m_output=null;
		this.state={Opened: false};
	}

	_['public'].Open=function () {
		this.setState({Opened: true});
	};

	_['public'].Toggle=function () {
		this.setState((state) => ({Opened: false===state.Opened}));
	};

	_['public'].Close=function () {
		this.setState({Opened: false});
	};

	_['public'].componentDidMount=function () {
		_(this).m_unsubscribe=Diagnostics.Capture.Subscribe((uncaught) => {
			if (true===uncaught) {
				this.Open();
			}
			else {
				this.forceUpdate();
			}
		});
		if (true===Diagnostics.Capture.HasUncaught()) {
			this.Open();
		}
	};

	_['public'].componentDidUpdate=function () {
		let output=_(this).m_output;
		if (null!=output) {
			output.scrollTop=output.scrollHeight;
		}
	};

	_['public'].componentWillUnmount=function () {
		_(this).m_unsubscribe?.();
	};

	_['public'].render=function () {
		if (false===this.state.Opened) {
			return null;
		}
		let $this=_(this);
		return React.createElement('div', {className: 'ca-window', 'data-role': 'debug-window', style: {pointerEvents: 'auto'}}
			, React.createElement('style', null, '.ca-diagnostics-host .ca-window>div{display:flex;flex-direction:column;overflow:hidden;border:1px solid #263248;border-radius:11px;background:#090e19;box-shadow:0 20px 60px #0009}.ca-diagnostics-host .ca-window>div>div:nth-child(2){flex:1;min-height:0;min-width:0;overflow:hidden}.ca-diagnostics-host .ca-window [data-modal-header]{height:32px;min-height:32px;display:flex;align-items:center;justify-content:space-between;background:#101828;border-bottom:1px solid #263248;cursor:move;user-select:none}.ca-diagnostics-host .ca-window [data-modal-header] button{height:100%;padding:0 12px;border:0;border-radius:0;background:transparent;color:#dbe4f4}')
			, React.createElement(Modal, {
				title: 'Debug'
				, defaultSize: {width: Math.min(700, window.innerWidth), height: Math.min(450, window.innerHeight)}
				, getContentMinimumSize: () => ({width: 300, height: 200})
				, allowContentWheel: true
				, zIndex: 60
				, onClose: () => this.Close()
			}, React.createElement('div', {
				ref: (element) => {
					$this.m_output=element;
				}
				, style: {height: '100%', overflow: 'auto', padding: 12, background: '#090e19', color: '#e5e7eb'}
			}, React.createElement('pre', {
				style: {margin: 0, font: '12px/1.5 monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text'}
			}, Diagnostics.Capture.GetEntries().join('\n\n')))));
	};

	_['protected'].m_unsubscribe=null;
	_['protected'].m_output=null;

	var Capture=Function.extend(Object, function () {
		var _=this(Capture);
		Capture=_[Capture];

		function Capture() {
			_['base'].apply(this, arguments);
			let $this=_(this);
			$this.m_entries=[];
			$this.m_listeners=new Set();
			$this.m_originals=new Map();
			$this.m_hasUncaught=false;
		}

		_['public'].Install=function () {
			let $this=_(this);
			if (0<$this.m_originals.size) {
				return;
			}
			for (let level of ['log', 'info', 'warn', 'error', 'debug']) {
				let original=console[level];
				$this.m_originals.set(level, original);
				console[level]=(...args) => {
					this.Record(level, args);
					return original.apply(console, args);
				};
			}
			globalThis.addEventListener('error', (event) => {
				this.Uncaught('Uncaught error:', event.error??event.message);
			});
			globalThis.addEventListener('unhandledrejection', (event) => {
				this.Uncaught('Unhandled rejection:', event.reason);
			});
		};

		_['public'].Uncaught=function (message, error) {
			_(this).m_hasUncaught=true;
			this.Record('error', [message, error], true);
		};

		_['public'].Record=function (level, args, uncaught) {
			let $this=_(this);
			$this.m_entries.push(`[${new Date().toLocaleTimeString()}] ${level.toUpperCase()} ${args.map((value) => this.Format(value)).join(' ')}`);
			for (let listener of $this.m_listeners) {
				try {
					listener(true===uncaught);
				}
				catch (error) {
					$this.m_entries.push(`[${new Date().toLocaleTimeString()}] ERROR ${this.Format(error)}`);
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
			_(this).m_listeners.add(listener);
			return () => _(this).m_listeners.delete(listener);
		};

		_['protected'].m_entries=null;
		_['protected'].m_listeners=null;
		_['protected'].m_originals=null;
		_['protected'].m_hasUncaught=false;

	});

	Diagnostics.Capture=new Capture();
	Diagnostics.Capture.Install();
});
