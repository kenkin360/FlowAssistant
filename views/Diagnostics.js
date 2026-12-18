var Diagnostics=Function.extend(Object, function () {
	var _=this(Diagnostics);
	Diagnostics=_[Diagnostics];
	let entries=[];
	let reported=new WeakSet();
	let events=new EventTarget();

	function Diagnostics() {
		_['base'].apply(this, arguments);
	}

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-diagnostics-host';
		(root.style).cssText='position:fixed;inset:0;pointer-events:none;z-index:200';
		host.appendChild(root);
		let $this=_(this);
		$this.m_root=root;
		$this.m_listener=(event) => {
			if (null!==$this.m_output) {
				($this.m_output).prepend($this.CreateRow(event.detail));
			}
			else if (true===event.detail[3]) {
				this.Open();
			}
		};
		events.addEventListener('error', $this.m_listener);
		if (true===entries.some((entry) => true===entry[3])) {
			this.Open();
		}
	};

	_['public'].Open=function () {
		let $this=_(this);
		if (null!==$this.m_modal) {
			return;
		}
		let modal=new Modal(DisplayText.GetText(navigator.language, 'debug'), 300, () => {}, () => this.Close(), () => this.Center());
		let output=modal.Mount($this.m_root);
		(output.style).cssText='height:100%;overflow:auto;padding:12px;background:#090e19;color:#e5e7eb';
		output.addEventListener('scroll', () => {
			if (24>=output.scrollHeight-output.scrollTop-output.clientHeight) {
				$this.LoadPage(output);
			}
		});
		$this.m_modal=modal;
		$this.m_output=output;
		modal.SetZIndex(200);
		this.Center();
		$this.LoadPage(output);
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
		let $this=_(this);
		($this.m_modal)?.Dispose();
		$this.m_modal=null;
		$this.m_output=null;
	};

	_['protected'].LoadPage=function (output) {
		let end=entries.length-output.childElementCount;
		entries.slice(Math.max(0, end-20), end).reverse().forEach((entry) => output.append(_(this).CreateRow(entry)));
	};

	_['protected'].CreateRow=function ([time, context, error]) {
		let row=document.createElement('details');
		row.innerHTML='<summary></summary><div></div>';
		(row.style).cssText='padding:10px 4px;border-bottom:1px solid #263248';
		let [summary, body]=row.children;
		(summary.style).cssText='cursor:pointer;color:#fda4af;overflow-wrap:anywhere';
		(body.style).cssText='padding:8px 0;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text';
		summary.append(new Date(time).toLocaleTimeString(), ' ', DisplayText.GetText(navigator.language, context??'debugError'));
		row.addEventListener('toggle', () => {
			if (true===row.open) {
				body.textContent=Diagnostics.GetMessage(error);
			}
		});
		return row;
	};

	_['public'].Dispose=function () {
		this.Close();
		events.removeEventListener('error', _(this).m_listener);
		(_(this).m_root)?.remove();
		_(this).m_root=null;
	};

	_['protected'].m_root=null;
	_['protected'].m_modal=null;
	_['protected'].m_output=null;
	_['protected'].m_listener=null;

	Diagnostics.GetMessage=function (error) {
		let message=error?.message??error;
		return (null==message)||(Object(message)===message)?DisplayText.GetText(navigator.language, 'debugError'):String(message);
	};

	Diagnostics.Record=function (error, context, uncaught=false) {
		if (true===reported.has(error)) {
			return;
		}
		if (Object(error)===error) {
			reported.add(error);
		}
		let entry=[Date.now(), context, error, uncaught];
		entries.push(entry);
		events.dispatchEvent(new CustomEvent('error', {detail:entry}));
	};

	Diagnostics.Install=function (target=globalThis) {
		for (let type of ['error', 'unhandledrejection']) {
			target.addEventListener(type, (event) => {
				event.preventDefault();
				Diagnostics.Record(event.error??event.reason??event.message, target===globalThis?type:'scriptError', true);
			});
		}
	};

	Diagnostics.Install();
});
