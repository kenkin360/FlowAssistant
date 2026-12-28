var Diagnostics=Function.extend(Object, function () {
	var _=this(Diagnostics);
	Diagnostics=_[Diagnostics];

	function Diagnostics(target) {
		_['base'].apply(this, arguments);
		_(this).m_debugger=target;
	}

	Diagnostics.ScrollEdgeTolerancePixels=24;

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-diagnostics-host';
		(root.style).cssText='position:fixed;inset:0;pointer-events:none;z-index:200';
		host.appendChild(root);
		_(this).m_root=root;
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
		$this.m_unsubscribe=($this.m_debugger).Subscribe((event) => $this.OnRecord(event.detail));
		$this.LoadOlder();
		output.scrollTop=output.scrollHeight;
	};

	_['protected'].OnRecord=function (entry) {
		let output=_(this).m_output;
		let atBottom=Diagnostics.ScrollEdgeTolerancePixels>=output.scrollHeight-output.scrollTop-output.clientHeight;
		output.append(_(this).CreateRow(entry));
		if (true===atBottom) {
			output.scrollTop=output.scrollHeight;
		}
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
		$this.m_unsubscribe?.();
		$this.m_unsubscribe=null;
		($this.m_modal)?.Dispose();
		$this.m_modal=null;
		$this.m_output=null;
	};

	_['protected'].LoadOlder=function () {
		let output=_(this).m_output;
		if (Diagnostics.ScrollEdgeTolerancePixels<output.scrollTop) {
			return;
		}
		let entries=(_(this).m_debugger).GetEntries();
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

	_['protected'].CreateRow=function ([time, error, kind]) {
		let row=document.createElement('details');
		(row.style).cssText='padding:8px;border-bottom:1px solid #263248';
		row.innerHTML='<summary></summary><div style="white-space:pre-wrap;overflow-wrap:anywhere;user-select:text"></div>';
		let [summary, body]=row.children;
		let title=DisplayText.GetText(navigator.language??'en', kind==='agent'?'agent':error?.name??'error');
		summary.append(time.toLocaleTimeString(), ' ', title);
		row.ontoggle=() => {
			if (true===row.open) {
				let cause=null==error?.cause?'':`\nCause: ${error.cause}`;
				let stack=null==error?.stack?'':`\nStack:\n${error.stack}`;
				let content=String(error??'');
				body.textContent=`${0===content.trim().length?JSON.stringify(error)??'undefined':content}${cause}${stack}`;
			}
		};
		return row;
	};

	_['public'].Dispose=function () {
		this.Close();
		(_(this).m_root)?.remove();
		_(this).m_root=null;
	};

	_['protected'].m_root=null;
	_['protected'].m_modal=null;
	_['protected'].m_output=null;
	_['protected'].m_debugger=null;
	_['protected'].m_unsubscribe=null;
});
