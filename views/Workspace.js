var Workspace=Function.extend(Object, function () {
	var _=this(Workspace);
	Workspace=_[Workspace];

	function Workspace(diagnostics) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_root=null;
		$this.m_views=[];
		$this.m_urls=new Map();
		$this.m_diagnostics=diagnostics;
		$this.m_debugSubscription=null;
		$this.m_focused=null;
		$this.m_target=null;
		$this.m_nextZIndex=50;
	}

	Workspace.Views=['Editor', 'Dialogue'];

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-app';
		(root.style).cssText='position:fixed;inset:0;width:100%;height:100%';
		root.innerHTML=this.GetLayout();
		host.appendChild(root);
		_(this).m_root=root;
		root.onclick=(event) => {
			try {
				this.HandleClick(event);
			}
			catch (error) {
				(ThrowHelper.Log).call(Debugger.Default, error);
			}
		};
		this.Localize();
		_(this).WatchDebugger();
		this.OpenView('Editor');
		this.OpenView('Dialogue');
		this.ArrangeModals();
	};

	_['public'].OpenView=function (name, content) {
		if (false===(Workspace.Views).includes(name)) {
			return null;
		}
		let type=(TypeLoader.Default).GetDeclaration(name);
		content=_(this).ResolveContent(name, content);
		if (null!=content) {
			let existing=this.GetViewFor(content);
			if (null!=existing) {
				this.CloseView(existing, true);
			}
		}
		let view=new type(this, content);
		let modal=new Modal(this.Text(type.TitleKey), type.MinimumWidth
			, () => this.Focus(view)
			, () => this.CloseView(view)
			, () => this.ArrangeModals(view));
		view.Modal=modal;
		(_(this).m_views).push(view);
		let host=modal.Mount((_(this).m_root).querySelector('[data-slot="overlay"]'));
		view.Mount(host);
		_(this).SetInitialTarget(view);
		this.ArrangeModals(view);
		this.Focus(view);
		return view;
	};

	_['protected'].ResolveContent=function (name, content) {
		if (undefined!==content) {
			return content;
		}
		return name==='Editor'?_(this).CreateArtwork():_(this).CreateConversation();
	};

	_['protected'].GetImageService=function () {
		return new ImageService(async (image) => {
			let source=new Image();
			source.src=`data:${image.mimeType};base64,${image.base64}`;
			await source.decode();
			if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
				(ThrowHelper.Throw).call(Debugger.Default, 'Unable to read image dimensions.');
			}
			return new Dimensions(source.naturalWidth, source.naturalHeight);
		});
	};

	_['protected'].GetVideoService=function () {
		return new VideoService();
	};

	_['protected'].CreateArtwork=function () {
		return new Artwork(() => _(this).GetImageService(), () => _(this).GetVideoService()
			, (event, image) => {
				let conversation=this.GetDialogue()?.Conversation;
				conversation?.ReportResult(conversation.GetParticipant(), event, image);
			});
	};

	_['protected'].CreateConversation=function () {
		let target=new Debugger();
		let conversation=new Conversation(target, () => _(this).GetImageService()
			, () => _(this).GetVideoService()
			, () => _(this).CreateArtwork()
			, (name, args, source) => this.Invoke(name, args, source));
		let assistant=new Assistant(
			(name, args, previous) => conversation.Invoke(name, args, previous)
			, (attachment) => _(this).GetImageService().GetRequestOptions(attachment??(conversation.TargetArtwork)?.GetActiveMedia())
			, (value) => _(this).GetImageService().GetAttachment(value)
			, target);
		conversation.AddParticipant(assistant);
		conversation.Start(navigator.language).catch((error) => (ThrowHelper.Log).call(target, error));
		return conversation;
	};

	_['public'].CloseView=function (view, retain=false) {
		let $this=_(this);
		if (false===($this.m_views).includes(view)) {
			return null;
		}
		let content=view instanceof Editor?view.Artwork:view instanceof Dialogue?view.Conversation:null;
		$this.m_views=($this.m_views).filter((entry) => entry!==view);
		view.Unmount();
		(view.Modal).Dispose();
		if ($this.m_target===view) {
			$this.m_target=($this.m_views).find((entry) => entry instanceof Editor)??null;
		}
		if ($this.m_focused===view) {
			$this.m_focused=($this.m_views).at(-1)??null;
		}
		if (true!==retain) {
			if (view instanceof Editor) {
				_(this).DetachTarget(content);
			}
			content?.Dispose();
		}
		this.ReleaseUrls();
		return true===retain?content:null;
	};

	_['public'].Focus=function (view) {
		let $this=_(this);
		$this.m_focused=view;
		(view.Modal).SetZIndex(++$this.m_nextZIndex);
		if (false===(view instanceof Editor)) {
			return;
		}
		$this.m_target=view;
		_(this).AssignTarget(view.Artwork);
	};

	_['protected'].GetConversations=function () {
		return (_(this).m_views).filter((view) => view instanceof Dialogue)
			.map((view) => view.Conversation).filter((conversation) => null!=conversation);
	};

	_['protected'].SetInitialTarget=function (view) {
		if (false===(view instanceof Dialogue)) {
			return;
		}
		if (null!=view.Conversation) {
			if (null===(view.Conversation).TargetArtwork) {
				(view.Conversation).TargetArtwork=(_(this).m_target)?.Artwork??null;
			}
		}
	};

	_['protected'].AssignTarget=function (artwork) {
		for (let conversation of _(this).GetConversations()) {
			if (false===conversation.IsTargetPinned) {
				conversation.TargetArtwork=artwork;
			}
		}
	};

	_['protected'].DetachTarget=function (artwork) {
		for (let conversation of _(this).GetConversations()) {
			if (conversation.TargetArtwork===artwork) {
				conversation.TargetArtwork=(_(this).m_target)?.Artwork??null;
				conversation.IsTargetPinned=false;
			}
		}
	};

	_['public'].GetTargets=function () {
		return (_(this).m_views).filter((view) => view instanceof Editor).map((view) => view.Id+': '+((view.Artwork)?.GetActiveMedia()?.Title??'Empty')).join('\n');
	};

	_['public'].GetEditor=function (id) {
		let $this=_(this);
		let editor=$this.m_target;
		if (null!=id) {
			editor=($this.m_views).find((view) => (view instanceof Editor)?view.Id===id:false);
			if (undefined===editor) {
				(ThrowHelper.Throw).call(Debugger.Default, 'Target Editor is not open: '+id);
			}
		}
		return editor??($this.m_views).find((view) => view instanceof Editor)??null;
	};

	_['public'].SelectTarget=function (id, dialogue) {
		let editor=this.GetEditor(id);
		if (null===editor) {
			(ThrowHelper.Throw).call(Debugger.Default, 'No Editor is open.');
		}
		_(this).EnsureArtwork(editor);
		if (dialogue instanceof Conversation) {
			dialogue.TargetArtwork=editor.Artwork;
			dialogue.IsTargetPinned=true;
		}
		else {
			_(this).m_target=editor;
		}
		return editor.Id;
	};

	_['public'].GetViewFor=function (content) {
		return (_(this).m_views).find((view) => view instanceof Editor?view.Artwork===content:view instanceof Dialogue?view.Conversation===content:false)??null;
	};

	_['public'].Invoke=function (name, args, source) {
		if (name==='Workspace.GetTargets') {
			return this.GetTargets();
		}
		if (name==='Workspace.SelectTarget') {
			return this.SelectTarget(args, source);
		}
		if (name==='Workspace.ShowArtwork') {
			return _(this).ShowArtwork(this, args);
		}
		(ThrowHelper.Throw).call(Debugger.Default, 'Unknown UI action: '+name);
	};

	_['protected'].ShowArtwork=function (workspace, artwork) {
		let editor=workspace.GetEditor();
		if (null!=editor) {
			if (null===editor.Artwork) {
				editor.Attach(artwork);
				return editor.Id;
			}
		}
		return (workspace.OpenView('Editor', artwork)).Id;
	};

	_['public'].EnsureArtwork=function (editor) {
		if (null!==editor.Artwork) {
			return editor.Artwork;
		}
		editor.Attach(_(this).CreateArtwork());
		if (_(this).m_target===editor) {
			_(this).AssignEmptyTargets(editor.Artwork);
		}
		return editor.Artwork;
	};

	_['protected'].AssignEmptyTargets=function (artwork) {
		for (let conversation of _(this).GetConversations()) {
			if (true===conversation.IsTargetPinned) {
				continue;
			}
			if (null===conversation.TargetArtwork) {
				conversation.TargetArtwork=artwork;
			}
		}
	};

	_['public'].GetUrl=function (media) {
		if (null==media?.Data) {
			return null;
		}
		let $this=_(this);
		if (false===($this.m_urls).has(media)) {
			($this.m_urls).set(media, URL.createObjectURL(media.Data));
		}
		return ($this.m_urls).get(media);
	};

	_['public'].ReleaseUrls=function () {
		let $this=_(this);
		let used=_(this).GetUsedMedia();
		for (let [media, url] of $this.m_urls) {
			if (false===used.includes(media)) {
				URL.revokeObjectURL(url);
				($this.m_urls).delete(media);
			}
		}
	};

	_['protected'].GetUsedMedia=function () {
		let used=[];
		for (let view of _(this).m_views) {
			if (view instanceof Editor) {
				used.push(...((view.Artwork)?.History??[]));
			}
			if (view instanceof Dialogue) {
				used.push(...((view.Conversation)?.GetMessages()??[]).map((message) => message.Attachment));
			}
		}
		return used;
	};

	_['public'].GetDialogue=function () {
		let focused=_(this).m_focused;
		return focused instanceof Dialogue?focused:(_(this).m_views).find((view) => view instanceof Dialogue)??null;
	};

	_['public'].OpenDiagnostics=function () {
		let $this=_(this);
		if (null===$this.m_diagnostics) {
			$this.m_diagnostics=new Diagnostics(Debugger.Default);
			($this.m_diagnostics).Mount(document.body);
		}
		($this.m_diagnostics).Open();
	};

	_['public'].ToggleDiagnostics=function () {
		let $this=_(this);
		if (null===$this.m_diagnostics) {
			this.OpenDiagnostics();
			return;
		}
		($this.m_diagnostics).Toggle();
	};

	_['protected'].WatchDebugger=function () {
		let $this=_(this);
		$this.m_debugSubscription=(Debugger.Default).Subscribe((event) => {
			if (event.detail[2]==='uncaught') {
				this.OpenDiagnostics();
			}
		});
	};

	_['public'].GetLocale=function () {
		let locale=navigator.language??'en';
		return /^en(?:-|$)/i.test(locale)?'en':locale;
	};

	_['public'].Text=function (key) {
		return DisplayText.GetText(this.GetLocale(), key);
	};

	_['public'].Localize=function () {
		let root=_(this).m_root;
		let entries=(DisplayText.Default).GetEntries();
		for (let node of root.querySelectorAll('[data-i18n]')) {
			if (((Object.prototype).hasOwnProperty).call(entries, (node.dataset).i18n)) {
				node.textContent=this.Text((node.dataset).i18n);
			}
		}
		let navigation=root.querySelector('[data-role="navigation"]');
		navigation.replaceChildren(...(Workspace.Views).map((name) => {
			let view=(TypeLoader.Default).GetDeclaration(name);
			let button=document.createElement('button');
			(button.dataset).control='open-view';
			(button.dataset).view=view.Name;
			button.textContent=this.Text(view.TitleKey);
			return button;
		}));
	};

	_['public'].HandleClick=function (event) {
		let target=(event.target).closest?.('[data-control]');
		if ((null==target)||(true!==(_(this).m_root).contains(target))) {
			return;
		}
		if ((target.dataset).control==='debug-window') {
			this.ToggleDiagnostics();
		}
		else if ((target.dataset).control==='open-view') {
			this.OpenView((target.dataset).view);
		}
	};

	_['public'].ArrangeModals=function (view) {
		let rect=(_(this).m_root).getBoundingClientRect();
		let header=(_(this).m_root).querySelector('header').offsetHeight;
		let views=_(this).m_views;
		for (let index=0; index<views.length; index++) {
			let current=views[index];
			let targetView=undefined===view?current:view;
			if (targetView!==current) {
				continue;
			}
			if (views.length===2) {
				_(this).PositionPairedModal(current, index, views, rect, header);
			}
			else {
				_(this).PositionModal(current, index, rect, header);
			}
		}
	};

	_['protected'].PositionModal=function (view, index, rect, header) {
		let width=Math.max((view.constructor).MinimumWidth, Math.round(rect.width*0.58));
		let height=Math.max(272, Math.round(rect.height-header));
		let x=rect.left+Math.max(0, (rect.width-width)/2)+index*28;
		let y=rect.top+header+index*28;
		(view.Modal).SetBounds(x, y, width, height);
	};

	_['protected'].PositionPairedModal=function (view, index, views, rect, header) {
		let first=views[0];
		let weight=(first.constructor).Weight+((views[1]).constructor).Weight;
		let height=Math.max(272, Math.round(rect.height-header));
		if (rect.width<=760) {
			let width=Math.max((view.constructor).MinimumWidth, rect.width);
			height=Math.max(272, Math.round((rect.height-header)*(view.constructor).Weight/weight));
			let y=rect.top+header+(index===0?0:Math.max(272, Math.round((rect.height-header)*(first.constructor).Weight/weight)));
			(view.Modal).SetBounds(rect.left, y, width, height);
			return;
		}
		let width=Math.max((view.constructor).MinimumWidth, Math.round(rect.width*(view.constructor).Weight/weight));
		let x=rect.left+(index===0?0:Math.max((first.constructor).MinimumWidth, Math.round(rect.width*(first.constructor).Weight/weight)));
		(view.Modal).SetBounds(x, rect.top+header, width, height);
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		$this.m_debugSubscription?.();
		($this.m_diagnostics)?.Dispose();
		for (let view of [...$this.m_views]) {
			this.CloseView(view);
		}
		for (let url of ($this.m_urls).values()) {
			URL.revokeObjectURL(url);
		}
		($this.m_urls).clear();
		if (null!==$this.m_root) {
			($this.m_root).onclick=null;
			($this.m_root).remove();
			$this.m_root=null;
		}
	};

	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app{box-sizing:border-box;min-height:360px;display:flex;flex-direction:column;background:#090e19;color:#e5e7eb;font:14px system-ui,sans-serif}
.ca-app *{box-sizing:border-box}
.ca-app button,.ca-app textarea{font:inherit}
.ca-app button{cursor:pointer;color:#dbe4f4;background:#202e45;border:1px solid #35445b;border-radius:7px;padding:6px 10px}
.ca-app button:hover:not(:disabled){background:#344563}
.ca-app button.ca-primary,.ca-app button.ca-selected{background:#5140ef;color:white;border-color:#5140ef}
.ca-app header{height:52px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:#101828;border-bottom:1px solid #263248}
.ca-app header strong{font-size:15px}
.ca-app header small{display:block;color:#9ba8bc;font-size:11px}
.ca-app .ca-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ca-app .ca-overlay{position:absolute;inset:0;z-index:30;pointer-events:none}
.ca-app .ca-modal-content{width:100%;height:100%;min-height:0;display:flex;flex-direction:column}
</style>
<header><div><strong>FlowAssistant</strong><small data-i18n="tagline">Describe an edit to use local tools, or generate an image</small></div><div class="ca-buttons"><button data-control="debug-window" data-i18n="debug"></button><div class="ca-buttons" data-role="navigation"></div></div></header>
<div class="ca-overlay" data-slot="overlay"></div>
`;
	};

	_['protected'].m_root=null;
	_['protected'].m_views=null;
	_['protected'].m_urls=null;
	_['protected'].m_diagnostics=null;
	_['protected'].m_focused=null;
	_['protected'].m_target=null;
	_['protected'].m_nextZIndex=50;
	_['protected'].m_debugSubscription=null;
});
