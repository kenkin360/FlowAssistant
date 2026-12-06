var Workspace=Function.extend(ViewBase, function () {
	var _=this(Workspace);
	Workspace=_[Workspace];

	function Workspace(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_modals=new Map();
		$this.m_views=new Map();
		$this.m_listeners=new Set();
		this.Conversation=new Conversation();
		this.Modules=props.Modules;
		this.Modules.Register('Conversation', this.Conversation);
		$this.m_assistant=new Assistant2(
			(name, args, previous) => {
				let editor=this.GetView('Editor');
				return null==editor?this.Modules.Invoke(name, args, previous):editor.Invoke(name, args, previous);
			}
			, (attachment) => this.GetView('Editor')?.GetRequestOptions(attachment)??null
			, (value) => this.GetView('Editor')?.GetAttachment(value)??null
			, undefined
			, async (code, context) => {
				await this.Modules.Initialize();
				return ExecuteScript.Run({code: code, context: context});
			});
		this.Conversation.AddParticipant($this.m_assistant);
		$this.m_unsubscribe=this.Conversation.Subscribe(() => this.Notify());
		this.state={Focused:Workspace.Loaded.at(-1)?.Name, Hidden:new Set()};
	}

	Workspace.Views=['Editor', 'Dialogue'];
	Workspace.Loaded=[];

	_['public'].Subscribe=function (listener) {
		_(this).m_listeners.add(listener);
		return () => _(this).m_listeners.delete(listener);
	};

	_['public'].GetView=function (name) {
		return _(this).m_views.get(name)??null;
	};

	_['public'].Notify=function () {
		let $this=_(this);
		for (let listener of $this.m_listeners) {
			try {
				listener();
			}
			catch (error) {
				ThrowHelper.Report(error, 'UI update failed:');
			}
		}
	};

	_['public'].Start=async function (language) {
		try {
			await this.Modules.Initialize();
		}
		catch (error) {
			ThrowHelper.Report(error, 'Module startup failed:');
		}
		return this.Conversation.Start(language);
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		this.Conversation.Stop();
		$this.m_unsubscribe?.();
		$this.m_views.clear();
		$this.m_listeners.clear();
	};

	Workspace.Load=async function (modules) {
		try {
			let locale=navigator.language??'en';
			await DisplayText.GetInstance(/^en(?:-|$)/i.test(locale)?'en':locale);
		}
		catch (error) {
			ThrowHelper.Report(error, 'Translation failed:');
		}
		Workspace.Loaded=[];
		for (let name of Workspace.Views) {
			try {
				await modules.Install({name:name, source:Bundle.SourceUrl(`views/${name}.js`)});
				Workspace.Loaded.push(modules.Get(name));
			}
			catch (error) {
				ThrowHelper.Report(error, `UI module failed to load: ${name}`);
			}
		}
	};

	'@@override'
	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app{position:relative;box-sizing:border-box;width:100%;height:100%;min-height:360px;display:flex;flex-direction:column;background:#090e19;color:#e5e7eb;font:14px system-ui,sans-serif}
.ca-app *{box-sizing:border-box}
.ca-app button,.ca-app textarea{font:inherit}
.ca-app button{cursor:pointer}
.ca-app button:disabled{opacity:.4;cursor:default}
.ca-app header{height:52px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:#101828;border-bottom:1px solid #263248}
.ca-app header strong{font-size:15px}
.ca-app header small{display:block;color:#9ba8bc;font-size:11px}
.ca-app .ca-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ca-app button{color:#dbe4f4;background:#202e45;border:1px solid #35445b;border-radius:7px;padding:6px 10px}
.ca-app button:hover:not(:disabled){background:#344563}
.ca-app button.ca-primary,.ca-app button.ca-selected{background:#5140ef;color:white;border-color:#5140ef}
.ca-app .ca-slot{display:flex;align-items:center;gap:6px}
.ca-app .ca-overlay{position:absolute;inset:0;z-index:30;pointer-events:none}
.ca-app .ca-overlay>*{pointer-events:auto}
.ca-app .ca-error{color:#fda4af}
.ca-app .ca-window>div{display:flex;flex-direction:column;overflow:hidden;border:1px solid #263248;border-radius:11px;background:#090e19;box-shadow:0 20px 60px #0009}
.ca-app .ca-window>div>div:nth-child(2){flex:1;min-height:0;min-width:0;overflow:hidden}
.ca-app .ca-modal-content{width:100%;height:100%;min-height:0;display:flex;flex-direction:column}
.ca-app .ca-window [data-modal-header]{height:32px;min-height:32px;display:flex;align-items:center;justify-content:space-between;background:#101828;border-bottom:1px solid #263248;cursor:move;user-select:none}
.ca-app .ca-window [data-modal-header]>div:first-child{min-width:0;padding:0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ca-app .ca-window [data-modal-header]>div:last-child{height:100%;display:flex}
.ca-app .ca-window [data-modal-header] button{height:100%;padding:0 12px;border:0;border-radius:0;background:transparent}
.ca-app .ca-window [data-modal-header] button:hover{background:#344563}
.ca-app [data-slot="overlay"]{z-index:200}
</style>
<header><div><strong>FlowAssistant</strong><small data-i18n="tagline">Describe an edit to use local tools, or generate an image</small></div><div class="ca-buttons"><button data-control="debug-window">Debug</button><div class="ca-buttons" data-role="navigation"></div></div></header>
<div class="ca-slot ca-overlay" data-slot="overlay"></div>
`;
	};

	_['public'].Text=function (key) {
		return DisplayText.GetText(_(this).GetLocale(), key);
	};

	_['protected'].GetLocale=function () {
		let locale=navigator.language??'en';
		return /^en(?:-|$)/i.test(locale)?'en':locale;
	};

	_['public'].Localize=function () {
		let $this=_(this);
		if (null==$this.m_root) {
			return;
		}
		for (let node of $this.m_root.querySelectorAll('[data-i18n]')) {
			if (Object.prototype.hasOwnProperty.call(DisplayText.Default.Entries, node.dataset.i18n)) {
				node.textContent=this.Text(node.dataset.i18n);
			}
		}
		for (let node of $this.m_root.querySelectorAll('[data-i18n-placeholder]')) {
			if (Object.prototype.hasOwnProperty.call(DisplayText.Default.Entries, node.dataset.i18nPlaceholder)) {
				node.placeholder=this.Text(node.dataset.i18nPlaceholder);
			}
		}
		let navigation=$this.m_root.querySelector('[data-role="navigation"]');
		if (null!=navigation) {
			navigation.replaceChildren(...Workspace.Loaded.map((view) => {
				let button=document.createElement('button');
				button.dataset.control='open-view';
				button.dataset.view=view.Name;
				button.textContent=this.Text(view.TitleKey);
				return button;
			}));
		}
	};

	'@@override'
	_['public'].componentDidMount=function () {
		let $this=_(this);
		$this.m_root.onclick=(event) => {
			$this.HandleClick(event).catch((error) => ThrowHelper.Report(error, 'UI event failed:'));
		};
		this.Localize();
		$this.ArrangeModals();
		this.Start(navigator.language).catch((error) => ThrowHelper.Report(error, 'UI event failed:'));
	};

	'@@override'
	_['public'].componentDidUpdate=function () {
		this.Localize();
	};

	'@@override'
	_['public'].HandleClick=async function (event) {
		let $this=_(this);
		let target=event.target.closest?.('[data-control]');
		if ((null==target)||(true!==$this.m_root?.contains(target))) {
			return;
		}
		if (target.dataset.control==='debug-window') {
			this.props.Diagnostics?.Toggle();
			return;
		}
		if (target.dataset.control==='open-view') {
			let view=Workspace.Loaded.find((entry) => entry.Name===target.dataset.view);
			if (undefined!==view) {
				let hidden=new Set(this.state.Hidden);
				if (true===hidden.has(view.Name)) {
					hidden.delete(view.Name);
				}
				else {
					hidden.add(view.Name);
				}
				this.setState({Focused:view.Name, Hidden:hidden});
			}
			return;
		}
	};

	'@@override'
	_['public'].componentWillUnmount=function () {
		let $this=_(this);
		if (null!=$this.m_root) {
			$this.m_root.onclick=null;
		}
		this.Dispose();
	};

	_['protected'].ArrangeModals=function (name) {
		let $this=_(this);
		if (null==$this.m_root) {
			return;
		}
		let rect=$this.m_root.getBoundingClientRect();
		let header=$this.m_root.querySelector('header')?.offsetHeight??52;
		let height=Math.max(272, Math.round(rect.height-header));
		let weight=Workspace.Loaded.reduce((sum, view) => sum+view.Weight, 0);
		let available=Math.max(rect.width, Workspace.Loaded.reduce((sum, view) => sum+view.MinimumWidth, 0));
		let x=rect.left;
		let y=rect.top+header;
		for (let view of Workspace.Loaded) {
			let minimum=Workspace.Loaded.slice(Workspace.Loaded.indexOf(view)+1).reduce((sum, entry) => sum+entry.MinimumWidth, 0);
			let width=Math.max(view.MinimumWidth, Math.min(Math.round(rect.width*view.Weight/weight), available-minimum));
			let size={width, height};
			let position={x, y};
			if (rect.width<=760) {
				size={width:Math.max(view.MinimumWidth, rect.width), height:Math.max(272, Math.round(height*view.Weight/weight))};
				y+=size.height;
			}
			else {
				x+=size.width;
				available-=size.width;
			}
			if ((undefined===name)||(name===view.Name)) {
				$this.m_modals.get(view.Name)?.setState({position, size});
			}
		}
	};

	'@@override'
	_['public'].render=function () {
		let $this=_(this);
		return React.createElement('div', {ref:(element) => $this.m_root=element, className:'ca-app', 'data-role':'app', style:{height:'100%', width:'100%'}}
			, React.createElement('div', {dangerouslySetInnerHTML:{__html:this.LocalizeLayout(this.GetLayout(), (key) => this.Text(key))}})
			, ...Workspace.Loaded.map((view) => React.createElement('div', {
				key:view.Name, className:'ca-window', 'data-view':view.Name, style:{display:true===this.state.Hidden.has(view.Name)?'none':''}
			}, React.createElement(Modal, {
				title:this.Text(view.TitleKey)
				, ref:(modal) => $this.m_modals.set(view.Name, modal)
				, defaultSize:{width:Math.round(window.innerWidth*view.Weight), height:window.innerHeight-52}
				, getContentMinimumSize:() => ({width:view.MinimumWidth, height:240})
				, allowContentWheel:true
				, zIndex:this.state.Focused===view.Name?52:51
				, onFocus:() => {
					if (this.state.Focused!==view.Name) {
						this.setState({Focused:view.Name});
					}
				}
				, onResetPosition:() => $this.ArrangeModals(view.Name)
				, onClose:() => this.setState({Hidden:new Set([...this.state.Hidden, view.Name])})
			}, React.createElement(view, {
				Workspace:this
				, Text:(key) => this.Text(key)
				, Locale:$this.GetLocale()
				, ref:(instance) => {
					if (null==instance) {
						$this.m_views.delete(view.Name);
					}
					else {
						$this.m_views.set(view.Name, instance);
					}
				}
			})))));
	};

	_['protected'].m_modals=null;
	_['protected'].m_views=null;

	_['public'].Conversation=null;
	_['public'].Modules=null;
	_['protected'].m_unsubscribe=null;
	_['protected'].m_listeners=null;
	_['protected'].m_assistant=null;
});
