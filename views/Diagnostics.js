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

	_['public'].CopyEntry=async function (entry) {
		let contents=`[${entry[0]}] ${entry[1].toUpperCase()}\n${entry[2].map((field) => `${field[0]}: ${field[1]}`).join('\n')}`;
		if (undefined!==navigator.clipboard?.writeText) {
			try {
				await navigator.clipboard.writeText(contents);
				return;
			}
			catch (error) {
				Diagnostics.Capture.Record('warn', ['Debug clipboard API failed:', error]);
			}
		}
		let input=document.createElement('textarea');
		input.value=contents;
		input.style.position='fixed';
		input.style.opacity='0';
		document.body.appendChild(input);
		try {
			input.select();
			if (false===document.execCommand('copy')) {
				throw new Error('Unable to copy debug entry.');
			}
		}
		catch (error) {
			ThrowHelper.Report(error, 'Debug copy failed:');
		}
		finally {
			input.remove();
		}
	};

	_['protected'].RenderData=function (value, depth) {
		if ((null===value)||(false===(value instanceof Object))) {
			return React.createElement('pre', null, null===value?'null':String(value));
		}
		let keys=Object.keys(value);
		let label=Array.isArray(value)?`Array (${value.length})`:`Object (${keys.length})`;
		return React.createElement('details', {className:'ca-debug-tree', open:0===depth}
			, React.createElement('summary', null, label)
			, React.createElement('table', {className:'ca-debug-tree-table'}
				, React.createElement('tbody', null, ...keys.map((key) => React.createElement('tr', {key:key}
					, React.createElement('th', {className:'ca-debug-key'}, key)
					, React.createElement('td', null, _(this).RenderData(value[key], depth+1)))))));
	};

	_['protected'].RenderField=function (value) {
		let parsed;
		try {
			parsed=JSON.parse(value);
		}
		catch (error) {
			return React.createElement('pre', null, value);
		}
		if ((null===parsed)||(false===(parsed instanceof Object))) {
			return React.createElement('pre', null, value);
		}
		return React.createElement('div', null
			, _(this).RenderData(parsed, 0)
			, React.createElement('details', {className:'ca-debug-raw'}
				, React.createElement('summary', null, 'Raw JSON')
				, React.createElement('pre', null, value)));
	};

	_['public'].render=function () {
		if (false===this.state.Opened) {
			return null;
		}
		let $this=_(this);
		return React.createElement('div', {className: 'ca-window', 'data-role': 'debug-window', style: {pointerEvents: 'auto'}}
			, React.createElement('style', null, '.ca-diagnostics-host .ca-window>div{display:flex;flex-direction:column;overflow:hidden;border:1px solid #263248;border-radius:11px;background:#090e19;box-shadow:0 20px 60px #0009}.ca-diagnostics-host .ca-window>div>div:nth-child(2){flex:1;min-height:0;min-width:0;overflow:hidden}.ca-diagnostics-host .ca-window [data-modal-header]{height:32px;min-height:32px;display:flex;align-items:center;justify-content:space-between;background:#101828;border-bottom:1px solid #263248;cursor:move;user-select:none}.ca-diagnostics-host .ca-window [data-modal-header] button{height:100%;padding:0 12px;border:0;border-radius:0;background:transparent;color:#dbe4f4}.ca-diagnostics-host .ca-debug-entry{width:100%;margin:0 0 12px;border:1px solid #35445b;border-collapse:collapse;table-layout:fixed;font:12px/1.5 monospace}.ca-diagnostics-host .ca-debug-entry th,.ca-diagnostics-host .ca-debug-entry td{border:1px solid #263248;padding:6px 8px;text-align:left;vertical-align:top}.ca-diagnostics-host .ca-debug-entry thead{background:#17243a}.ca-diagnostics-host .ca-debug-entry .ca-debug-key{width:120px;color:#9ba8bc;overflow-wrap:anywhere}.ca-diagnostics-host .ca-debug-entry pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}.ca-diagnostics-host .ca-debug-entry button{padding:3px 8px}.ca-diagnostics-host .ca-debug-tree-table{width:100%;margin-top:6px;border-collapse:collapse;table-layout:fixed}.ca-diagnostics-host .ca-debug-tree summary,.ca-diagnostics-host .ca-debug-raw summary{cursor:pointer;color:#9dc5ff}.ca-diagnostics-host .ca-debug-raw{margin-top:8px}')
			, React.createElement(Modal, {
				title: 'Debug'
				, defaultSize: {width: Math.min(900, window.innerWidth), height: Math.min(600, window.innerHeight)}
				, getContentMinimumSize: () => ({width: 300, height: 200})
				, allowContentWheel: true
				, zIndex: 60
				, onClose: () => this.Close()
			}, React.createElement('div', {
				ref: (element) => {
					$this.m_output=element;
				}
				, style: {height: '100%', overflow: 'auto', padding: 12, background: '#090e19', color: '#e5e7eb'}
			}, ...Diagnostics.Capture.GetEntries().map((entry, index) => React.createElement('table', {
				key:index, className:'ca-debug-entry'
			}, React.createElement('thead', null, React.createElement('tr', null
				, React.createElement('th', {colSpan:2}, `${entry[0]}  ${entry[1].toUpperCase()}`)
				, React.createElement('th', {style:{width:80}}, React.createElement('button', {
					type:'button', onClick:() => this.CopyEntry(entry)
				}, 'Copy'))))
				, React.createElement('tbody', null, ...entry[2].map((field, position) => React.createElement('tr', {key:position}
					, React.createElement('th', {className:'ca-debug-key'}, field[0])
					, React.createElement('td', {colSpan:2}, $this.RenderField(field[1]))))))))));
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
			let fields=[];
			for (let index=0; index<args.length; index++) {
				let value=args[index];
				if (index===0) {
					fields.push(['Message', this.Format(value)]);
				}
				else if (Object.prototype.toString.call(value)==='[object String]') {
					if (true===value.endsWith(':')) {
						if (index+1<args.length) {
							fields.push([value.slice(0, -1), this.Format(args[index+1])]);
							index+=1;
						}
						else {
							fields.push([`Argument ${index+1}`, this.Format(value)]);
						}
					}
					else {
						fields.push([`Argument ${index+1}`, this.Format(value)]);
					}
				}
				else {
					fields.push([index===1?'Data':`Argument ${index+1}`, this.Format(value)]);
				}
			}
			$this.m_entries.push([new Date().toLocaleTimeString(), level, fields]);
			for (let listener of $this.m_listeners) {
				try {
					listener(true===uncaught);
				}
				catch (error) {
					$this.m_entries.push([new Date().toLocaleTimeString(), 'error', [['Error', this.Format(error)]]]);
				}
			}
		};

		_['public'].Format=function (value) {
			try {
				if (undefined!==value?.stack) {
				return String(value.stack);
				}
			if (undefined===value) {
				return 'undefined';
			}
			if (null===value) {
				return 'null';
			}
			if (Object.prototype.toString.call(value)==='[object String]') {
				return String(value);
			}
			let seen=new WeakSet();
			return JSON.stringify(value, (key, item) => {
				if (key==='base64') {
					return `[base64: ${String(item).length} characters]`;
				}
				if (item instanceof Blob) {
					return `[Blob: ${item.type}, ${item.size} bytes]`;
				}
				if (item instanceof Object) {
					if (true===seen.has(item)) {
						return '[Circular]';
					}
					seen.add(item);
				}
				return item;
			}, 2)??String(value);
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
