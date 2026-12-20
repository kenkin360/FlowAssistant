var Diagnostics=Function.extend(Object, function () {
	var _=this(Diagnostics);
	Diagnostics=_[Diagnostics];
	let entries=[];

	function Diagnostics() {
		_['base'].apply(this, arguments);
	}

	Diagnostics.ScrollEdgeTolerancePixels=24;

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-diagnostics-host';
		(root.style).cssText='position:fixed;inset:0;pointer-events:none;z-index:200';
		host.appendChild(root);
		_(this).m_root=root;
		let $this=_(this);
		$this.m_listener=(event) => {
			if (null!==$this.m_output) {
				let output=$this.m_output;
				let atBottom=Diagnostics.ScrollEdgeTolerancePixels>=output.scrollHeight-output.scrollTop-output.clientHeight;
				output.append($this.CreateRow(event.detail));
				if (true===atBottom) {
					output.scrollTop=output.scrollHeight;
				}
			}
			else if (true===event.detail[3]) {
				this.Open();
			}
		};
		(Diagnostics.Debugger).addEventListener('error', $this.m_listener);
		if (true===entries.some((entry) => true===entry[3])) {
			this.Open();
		}
	};

	_['public'].Open=function () {
		let $this=_(this);
		if (null!==$this.m_modal) {
			return;
		}
		let modal=new Modal(DisplayText.GetText(navigator.language??'en', 'debug'), 300, () => {}, () => this.Close(), () => this.Center());
		let output=modal.Mount($this.m_root);
		(output.style).cssText='height:100%;overflow:auto;padding:12px;background:#090e19;color:#e5e7eb';
		output.onscroll=() => $this.LoadOlder();
		$this.m_modal=modal;
		$this.m_output=output;
		modal.SetZIndex(200);
		this.Center();
		$this.LoadOlder();
		output.scrollTop=output.scrollHeight;
	};

	_['public'].Center=function () {
		let width=Math.min(700, window.innerWidth);
		let height=Math.min(450, window.innerHeight);
		(_(this).m_modal).SetBounds((window.innerWidth-width)/2, (window.innerHeight-height)/2, width, height);
	};

	_['public'].Toggle=function () {
		if (null===_(this).m_modal) {
			this.Open();
		}
		else {
			this.Close();
		}
	};

	_['public'].Close=function () {
		(_(this).m_modal)?.Dispose();
		_(this).m_modal=null;
		_(this).m_output=null;
	};

	_['protected'].LoadOlder=function () {
		let output=_(this).m_output;
		if (Diagnostics.ScrollEdgeTolerancePixels<output.scrollTop) {
			return;
		}
		let end=entries.length-output.childElementCount;
		let page=entries.slice(Math.max(0, end-20), end);
		let height=output.scrollHeight;
		output.prepend(...page.map((entry) => _(this).CreateRow(entry)));
		output.scrollTop+=output.scrollHeight-height;
		if (0<page.length) {
			if (output.scrollHeight<=output.clientHeight) {
				this.LoadOlder();
			}
		}
	};

	_['protected'].CreateRow=function ([time, error, description, , subject]) {
		let row=document.createElement('details');
		(row.style).cssText='padding:8px;border-bottom:1px solid #263248';
		row.innerHTML='<summary></summary><div style="white-space:pre-wrap;overflow-wrap:anywhere;user-select:text"></div>';
		let [summary, body]=row.children;
		let title=DisplayText.GetText(navigator.language??'en', description??error?.name??'error');
		summary.append(time.toLocaleTimeString(), ' ', title);
		if (undefined!==subject) {
			summary.append(' ', subject);
		}
		row.ontoggle=() => {
			if (true===row.open) {
				body.textContent=Diagnostics.Format(error);
			}
		};
		return row;
	};

	_['public'].Dispose=function () {
		this.Close();
		(Diagnostics.Debugger).removeEventListener('error', _(this).m_listener);
		(_(this).m_root)?.remove();
		_(this).m_root=null;
	};

	_['protected'].m_root=null;
	_['protected'].m_modal=null;
	_['protected'].m_output=null;
	_['protected'].m_listener=null;

	Diagnostics.Format=function (value) {
		if (0<(value?.stack?.length??0)) {
			return String(value.stack);
		}
		if (null!=value?.message) {
			return String(value.message);
		}
		if (String===value?.constructor) {
			return value;
		}
		try {
			return JSON.stringify(value)??String(value);
		}
		catch (error) {
			return String(value);
		}
	};

	Diagnostics.Read=function (index=0) {
		let entry=entries.at(-1-index);
		return undefined===entry?null:Diagnostics.Format(entry[1]);
	};

	Diagnostics.Record=function (error, description, uncaught=false, subject) {
		let entry=[new Date(), error, description, uncaught, subject];
		entries.push(entry);
		(Diagnostics.Debugger).dispatchEvent(new CustomEvent('error', {detail:entry}));
	};

	Diagnostics.Debugger=new EventTarget();
	Diagnostics.CaptureConsole=function (target) {
		let logger=target.console;
		for (let level of ['log', 'info', 'warn', 'error', 'debug']) {
			let original=logger[level];
			if (true===original.DiagnosticsInstalled) {
				continue;
			}
			let wrapped=(...args) => {
				Diagnostics.Record(args.map((value) => Diagnostics.Format(value)).join(' '), level);
				return original.apply(logger, args);
			};
			wrapped.DiagnosticsInstalled=true;
			logger[level]=wrapped;
		}
	};
	(Diagnostics.Debugger).Install=function (target=globalThis) {
		Diagnostics.CaptureConsole(target);
		for (let name of ['error', 'unhandledrejection']) {
			target.addEventListener(name, (event) => {
				event.preventDefault();
				Diagnostics.Record(event.error??event.reason??event.message, name, true);
			});
		}
	};
	(Diagnostics.Debugger).Install();
});
