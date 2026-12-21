var Dialogue=Function.extend(ViewBase, function () {
	var _=this(Dialogue);
	Dialogue=_[Dialogue];

	function Dialogue(workspace, conversation) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		this.Conversation=conversation??null;
		$this.m_lastMessages=null;
		$this.m_lastNode=null;
		$this.m_lastConsulting=null;
		$this.m_lastLocale=null;
		$this.m_diagnostics=null;
	}

	Dialogue.Name='Dialogue';
	Dialogue.TitleKey='dialogue';
	Dialogue.MinimumWidth=340;
	Dialogue.Weight=0.42;

	_['public'].Attach=function (conversation) {
		let $this=_(this);
		$this.m_unsubscribe?.();
		$this.m_unsubscribe=null;
		$this.m_diagnostics?.Dispose();
		$this.m_diagnostics=null;
		this.Conversation=conversation;
		$this.m_lastMessages=null;
		if (null!=$this.m_root) {
			this.Subscribe();
			this.Update(this.Workspace, (key) => (this.Workspace).Text(key), (this.Workspace).GetLocale());
		}
	};

	'@@override'
	_['public'].Subscribe=function () {
		if (null===this.Conversation) {
			return;
		}
		_(this).m_unsubscribe=(this.Conversation).Subscribe(() => {
			(this.Workspace).ReleaseUrls();
			this.Update(this.Workspace, (key) => (this.Workspace).Text(key), (this.Workspace).GetLocale());
		});
	};

	_['public'].GetDebugger=function () {
		return (this.Conversation).GetDebugger();
	};

	_['public'].ToggleDebug=function () {
		if (null===this.Conversation) {
			return;
		}
		let $this=_(this);
		if (null===$this.m_diagnostics) {
			$this.m_diagnostics=new Diagnostics(this.GetDebugger());
			($this.m_diagnostics).Mount(document.body);
		}
		($this.m_diagnostics).Toggle();
	};

	'@@override'
	_['public'].Dispose=function () {
		(_(this).m_diagnostics)?.Dispose();
		_(this).m_diagnostics=null;
	};

	Dialogue.Layout=String.raw`
<style>
.ca-app .ca-right{width:100%;height:100%;min-width:0;display:flex;flex-direction:column;min-height:0}
.ca-app .ca-dialogue-tools{flex:none;display:flex;justify-content:flex-end;padding:6px 12px;border-bottom:1px solid #263248}
.ca-app .ca-messages{flex:1;min-height:0;overflow:auto;padding:14px}
.ca-app .ca-list{display:flex;flex-direction:column;gap:13px}
.ca-app .ca-message{max-width:88%;border:1px solid #263653;background:#121d33;padding:11px 13px;border-radius:13px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.ca-app .ca-message.ca-external{align-self:flex-end;background:#4a36f5;border-color:#4a36f5}
.ca-app .ca-message.ca-assistant{align-self:flex-start}
.ca-app .ca-message small{display:block;color:#a7b6cf;font-size:10px;margin-bottom:5px}
.ca-app .ca-message img,.ca-app .ca-message video{max-width:100%;max-height:230px;display:block;margin:5px 0 8px;border-radius:5px}
.ca-app .ca-message .ca-prompt{font-size:11px;border-top:1px solid #344563;margin-top:9px;padding-top:8px;color:#c5d1ef}
.ca-app .ca-composer{flex:none;border-top:1px solid #263248;background:#101828;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.ca-app textarea{width:100%;min-height:64px;max-height:160px;resize:vertical;border:1px solid #354563;border-radius:9px;background:#090e19;color:#f3f5ff;padding:10px}
.ca-app .ca-input-row{display:flex;gap:7px;align-items:flex-end}
.ca-app .ca-input-row textarea{flex:1}
.ca-app .ca-thinking{align-self:flex-start;max-width:88%;padding:10px 12px;background:#202447;border:1px solid #5140ef;border-radius:9px;color:#e5e7eb;font-size:12px}
.ca-app .ca-thinking:before{content:"";display:inline-block;width:10px;height:10px;margin-right:8px;border:2px solid #a899ff;border-top-color:transparent;border-radius:50%;vertical-align:middle;animation:ca-spin .8s linear infinite}
@keyframes ca-spin{to{transform:rotate(360deg)}}
.ca-app .ca-messages,.ca-app .ca-message-text{user-select:text;-webkit-user-select:text}
.ca-app .ca-message-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}
.ca-app .ca-message-header small{margin-bottom:0}
.ca-app .ca-message-copy{flex:none;padding:1px 5px;font-size:10px;line-height:1.4;background:transparent;border:0;color:#b9c8e6}
.ca-app .ca-external .ca-message-copy{color:#fff}
</style>
<section class="ca-right"><div class="ca-dialogue-tools"><button type="button" data-control="debug" data-i18n="debug"></button></div><div class="ca-messages" data-role="messages"><div class="ca-list" data-role="message-list"></div></div><div class="ca-composer"><div class="ca-input-row"><textarea data-role="input" data-i18n-placeholder="input" placeholder="Discuss an idea, draw a rectangle, inspect code, or create a local tool…"></textarea><button class="ca-primary" data-control="send">Send</button><button data-control="stop" hidden>Stop</button></div></div></section>
`;

	'@@override'
	_['public'].GetLayout=function () {
		return Dialogue.Layout;
	};

	_['public'].GetInput=function () {
		let input=this.Node('input');
		let value=input?.value;
		if (null!=input) {
			input.value='';
		}
		return value;
	};

	_['public'].Submit=function () {
		return (this.Conversation)?.Receive('external', this.GetInput())??null;
	};

	'@@override'
	_['public'].HandleClick=function (event, workspace) {
		let target=(event.target).closest?.('[data-control]');
		if ((null==target)||(true!==(_(this).m_root)?.contains(target))) {
			return;
		}
		if ((target.dataset).control==='copy-message') {
			let message=((this.Conversation)?.GetMessages()??[]).find((entry) => entry.Id===(target.dataset).messageId);
			if (null!=message) {
				return this.CopyText(message.Text).catch((error) => (ThrowHelper.Log).call((this.GetDebugger()), error));
			}
			return;
		}
		if ((target.dataset).control==='debug') {
			return this.ToggleDebug();
		}
		if ((target.dataset).control==='send') {
			return this.Submit();
		}
		if ((target.dataset).control==='stop') {
			(this.Conversation)?.Stop();
		}
	};

	_['public'].CopyText=async function (value) {
		if (undefined!==(navigator.clipboard)?.writeText) {
			try {
				await (navigator.clipboard).writeText(value);
				return;
			}
			catch (error) {
				(ThrowHelper.Log).call((this.GetDebugger()), error);
			}
		}
		let input=document.createElement('textarea');
		input.value=value;
		(input.style).position='fixed';
		(input.style).opacity='0';
		(document.body).appendChild(input);
		try {
			input.select();
			if (false===document.execCommand('copy')) {
				(ThrowHelper.Throw).call((this.GetDebugger()), 'Unable to copy message.');
			}
		}
		finally {
			input.remove();
		}
	};

	'@@override'
	_['public'].HandleKeyDown=function (event, workspace) {
		if ((event.target!==this.Node('input'))||(event.key!=='Enter')||(true===event.shiftKey)||(true===event.isComposing)) {
			return;
		}
		event.preventDefault();
		return this.Submit();
	};

	'@@override'
	_['public'].Update=function (workspace, text, locale) {
		let $this=_(this);
		if (null==$this.m_root) {
			return;
		}
		_(this).UpdateControls(this, text);
		let messages=(this.Conversation)?.GetMessages()??[];
		let consulting=(this.Conversation)?.IsConsulting()??false;
		let list=this.Node('message-list');
		if (null==list) {
			$this.m_lastNode=null;
			return;
		}
		if (false===((messages!==$this.m_lastMessages)||(consulting!==$this.m_lastConsulting)||(list!==$this.m_lastNode)||(locale!==$this.m_lastLocale))) {
			return;
		}
		let items=messages.map((message) => _(this).CreateMessage(message, text, workspace, list));
		if (consulting) {
			items.push(_(this).CreateThinking(text));
		}
		list.replaceChildren(...items);
		$this.m_lastMessages=messages;
		$this.m_lastNode=list;
		$this.m_lastConsulting=consulting;
		$this.m_lastLocale=locale;
		_(this).ScrollToBottom(list);
	};

	_['protected'].UpdateControls=function (dialogue, text) {
		let root=_(this).m_root;
		let send=root.querySelector('[data-control="send"]');
		(new HtmlNode(send)).SetText(text('send'));
		send.disabled=null===dialogue.Conversation;
		let stop=root.querySelector('[data-control="stop"]');
		if (null!=stop) {
			stop.hidden=!((dialogue.Conversation)?.IsConsulting()??false);
			stop.textContent=text('stop');
		}
	};

	_['protected'].CreateMessage=function (message, text, workspace, list) {
		let item=document.createElement('div');
		item.className=`ca-message ca-${message.Sender}`;
		item.appendChild(_(this).CreateMessageHeader(message, text));
		let preview=_(this).CreatePreview(message, workspace, list);
		if (null!==preview) {
			item.appendChild(preview);
		}
		let body=document.createElement('div');
		body.className='ca-message-text';
		body.textContent=message.Text;
		item.appendChild(body);
		return item;
	};

	_['protected'].CreateMessageHeader=function (message, text) {
		let header=document.createElement('div');
		header.className='ca-message-header';
		let time=document.createElement('small');
		time.textContent=`${'external'===message.Sender?text('you'):text('agent')} · ${(message.Timestamp)?.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})??''}`;
		header.appendChild(time);
		let copy=document.createElement('button');
		copy.type='button';
		copy.className='ca-message-copy';
		(copy.dataset).control='copy-message';
		(copy.dataset).messageId=message.Id;
		copy.textContent=text('copy');
		header.appendChild(copy);
		return header;
	};

	_['protected'].CreatePreview=function (message, workspace, list) {
		let attachment=message.Attachment;
		if (false===((attachment instanceof Media.Image)||(attachment instanceof Media.Video))) {
			return null;
		}
		let source=workspace.GetUrl(attachment);
		if (null===source) {
			return null;
		}
		let preview=document.createElement(attachment instanceof Media.Video?'video':'img');
		if (attachment instanceof Media.Video) {
			preview.controls=true;
			preview.playsInline=true;
			preview.preload='metadata';
		}
		preview.src=source;
		if (attachment instanceof Media.Image) {
			preview.alt='Media result';
		}
		preview.addEventListener(attachment instanceof Media.Video?'loadedmetadata':'load', () => _(this).ScrollToBottom(list));
		return preview;
	};

	_['protected'].CreateThinking=function (text) {
		let thinking=document.createElement('div');
		thinking.className='ca-thinking';
		thinking.setAttribute('role', 'status');
		thinking.setAttribute('aria-live', 'polite');
		thinking.textContent=text('thinking');
		return thinking;
	};

	_['protected'].ScrollToBottom=function (list) {
		let area=list.closest('.ca-messages');
		if (null!=area) {
			area.scrollTop=area.scrollHeight;
		}
	};

	_['public'].Conversation=null;

	_['protected'].m_lastMessages=null;
	_['protected'].m_lastNode=null;
	_['protected'].m_lastConsulting=null;
	_['protected'].m_lastLocale=null;
	_['protected'].m_diagnostics=null;
});
